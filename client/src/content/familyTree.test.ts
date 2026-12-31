import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAMILY_PICTURE, RELATIVES, RELATIVE_IDS, portraitOf } from './familyTree';

const inPublic = (src: string) => new URL(`../../public${src}`, import.meta.url);

describe('the family tree content', () => {
  it('has a picture for everyone', () => {
    const missing = [FAMILY_PICTURE, ...RELATIVE_IDS.map(portraitOf)].filter(
      (src) => !existsSync(inPublic(src)),
    );
    expect(missing).toEqual([]);
  });

  it('agrees on who is whose child and who is married to whom', () => {
    for (const id of RELATIVE_IDS) {
      const { parents = [], partner } = RELATIVES[id];
      for (const parent of parents) expect(RELATIVES[parent].children).toContain(id);
      if (partner) expect(RELATIVES[partner].partner).toBe(id);
    }
  });
});
