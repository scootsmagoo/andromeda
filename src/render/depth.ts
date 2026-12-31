import * as THREE from 'three';

/**
 * How far away things are, from the paint on a boot to the edge of the system, in one buffer.
 *
 * There are two ways. The old one has every dot of every surface work out a logarithm and write it down, and a graphics card that has to wait for a dot's
 * depth until the dot is painted can't skip the ones behind something: a town drew its ground, dearly, and then a street on top of it. The better way turns the
 * numbers round, near is 1 and far is 0, where a float has precision to spare, and the card throws away what is hidden before painting it. The picture is the
 * same. Cards or browsers that can't turn the numbers round get the logarithm.
 */
export const NEAR = 0.1;
/** Metres along the camera's axis from what the buffer holds: `eyeZ`, in every shader. The logarithm needs `uLogFar`. And `nearNdc`, what the third coordinate is at the near end. */
export const eyeSource = (turned: boolean) => (turned ? `#define eyeZ(d) (${NEAR} / max(d, 1e-14))\n#define nearNdc 1.0\n` : '#define eyeZ(d) (exp2((d) * uLogFar) - 1.0)\n#define nearNdc -1.0\n');
/** The canvas's door to the graphics card, opened by us so that what the card can do is known before anything is built on it. Nothing is drawn straight to the screen but the finished picture, so that needs no depth. */
export function openCard(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('No WebGL 2 here'); return gl;
}
/** `?depth=log` asks for the old way, to compare. */
export const canTurn = (gl: WebGL2RenderingContext) => !/[?&]depth=log/.test(location.search) && !!gl.getExtension('EXT_clip_control');
// Three asks every camera to start again when it finds the numbers turned round, and the plain kind, for passes over the whole screen, has nothing to start again.
(THREE.Camera.prototype as unknown as { updateProjectionMatrix(): void }).updateProjectionMatrix ??= () => {};
/** Which way this renderer went. */
export const turned = (r: THREE.WebGLRenderer) => r.capabilities.reversedDepthBuffer;

const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), TURN = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, -1, 1, 0, 0, 0, 1);
/** From a place to where it is in a shadow map of our own that `cam` has just drawn: 0 to 1 each way, the third from near to far. Read the map with `mapZ`. */
export const shadowMatrix = (r: THREE.WebGLRenderer, cam: THREE.Camera, out: THREE.Matrix4) => out.copy(turned(r) ? TURN : HALF).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
export const MAP_Z = /* glsl */ `
#ifdef USE_REVERSED_DEPTH_BUFFER
  #define mapZ(d) (1.0 - (d))
#else
  #define mapZ(d) (d)
#endif
`;
/** What is drawn after everything near: the ground a town stands on is dear to paint, and mostly under streets and behind houses, which are there already. */
export const LATE = { ground: 5 };
