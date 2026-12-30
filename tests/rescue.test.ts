import { describe, expect, it } from 'vitest';
import { afterLoss, readMark } from '../src/ui/rescue';

describe('when the graphics driver gives up', () => {
  it('starts again with a lighter picture, then stops trying', () => {
    const a = afterLoss(null, 'high', 1000), b = afterLoss(a.mark, a.mark.quality, 60_000), c = afterLoss(b.mark, b.mark.quality, 120_000);
    expect([a.again, a.mark.quality]).toEqual([true, 'medium']); expect([b.again, b.mark.quality]).toEqual([true, 'low']); expect(c.again).toBe(false);
  });
  it('does not hold an old loss against it', () => { expect(afterLoss({ n: 5, at: 0, quality: 'low' }, 'low', 3_600_000).again).toBe(true); });
  it('makes nothing of a broken mark', () => { for (const s of [null, '', '{', '[]', '{"n":1}', '{"n":1,"at":2,"quality":"ultra"}']) expect(readMark(s)).toBeNull(); });
});
