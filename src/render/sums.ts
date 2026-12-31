/**
 * Two rules for arithmetic on a graphics card, learnt from a laptop on which the night sky was a black staircase.
 *
 * The language leaves pow() of a negative number to the driver. Most square a pow(x, 2.0) as anybody would; an Apple chip may answer "not a number", which paints black,
 * and which every blur, bloom and smaller copy hands on to its neighbours. So pow never sees a negative number, in our shaders or Three's: for even powers that is the right
 * answer, and for the rest there was none.
 */
const POW = '#define pow(x, y) pow(abs(x), y)\n';
export const soundSource = (s: string, more = '') => { const at = s.startsWith('#version') ? s.indexOf('\n') + 1 : 0; return s.slice(0, at) + POW + more + s.slice(at); };
/** Every shader this context is given from now on keeps to the first rule. */
export function soundSums(gl: Pick<WebGL2RenderingContext, 'shaderSource'>, more = '') {
  const give = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, source) => give(shader, soundSource(source, more));
}

/** And the second: what is about to be blurred or shrunk goes through `real` first, so that whatever still went wrong stays one black dot. By its bits, because a fast compiler takes isnan() for never. */
export const REAL_GLSL = /* glsl */ `
bool unreal(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
vec3 real(vec3 c) { return unreal(c.r) || unreal(c.g) || unreal(c.b) ? vec3(0.0) : c; }
vec4 real(vec4 c) { return unreal(c.r) || unreal(c.g) || unreal(c.b) || unreal(c.a) ? vec4(0.0) : c; }
`;
