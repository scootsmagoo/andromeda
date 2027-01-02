import { describe, expect, it } from 'vitest';
import { soundSource, soundSums } from '../src/render/sums';

describe('sums on a graphics card', () => {
  it('puts the rule about pow right after the version, which has to stay first', () => {
    const s = soundSource('#version 300 es\n#extension A : enable\nvoid main() {}').split('\n');
    expect(s[0]).toBe('#version 300 es'); expect(s[1]).toBe('#define pow(x, y) pow(abs(x), y)'); expect(s[2]).toBe('#extension A : enable');
    expect(soundSource('void main() {}').startsWith('#define pow')).toBe(true);
  });
  it('does so for every shader a context is given', () => {
    const got: string[] = [], gl = { shaderSource: (_: unknown, s: string) => { got.push(s); } } as unknown as WebGL2RenderingContext;
    soundSums(gl); gl.shaderSource({} as WebGLShader, '#version 300 es\nx');
    expect(got).toEqual(['#version 300 es\n#define pow(x, y) pow(abs(x), y)\nx']);
  });
});
