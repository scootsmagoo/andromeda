import { describe, expect, it } from 'vitest';
import { iconSvg } from '../src/ui/icons';
import { GOODS } from '../src/universe/goods';
import { ITEM } from '../src/universe/items';

describe('pictures of what is in the pack', () => {
  it('has one for everything that can be carried, shop goods too', () => { for (const id of [...Object.keys(ITEM), ...GOODS.map((g) => g.id)]) { const s = iconSvg(id); expect(s, id).toMatch(/^<svg .+<\/svg>$/); expect(s, id).not.toMatch(/NaN|undefined/); } });
});
