import { describe, expect, it } from 'vitest';
import { RELATIVE_IDS } from '../content/familyTree';
import {
  flightFrom,
  framePicture,
  layOutTree,
  litWith,
  routeToPoseidon,
  type TreeSpace,
} from './familyTreeLayout';

const LAPTOP: TreeSpace = {
  width: 1440,
  height: 843,
  stageLeft: 76,
  stageTop: 66,
  stageWidth: 1288,
};
const PHONE: TreeSpace = { width: 390, height: 787, stageLeft: 16, stageTop: 104, stageWidth: 358 };

describe('layOutTree', () => {
  it.each([
    ['a laptop', LAPTOP],
    ['a phone', PHONE],
  ])('keeps everybody on the screen and apart on %s', (_, space) => {
    const { spots, height } = layOutTree(space);
    const boxes = RELATIVE_IDS.map((id) => {
      const { left, top, width } = spots[id];
      return { left, top, right: left + width, bottom: top + width };
    });
    boxes.forEach((a, i) => {
      expect(space.stageLeft + a.left).toBeGreaterThanOrEqual(0);
      expect(space.stageLeft + a.right).toBeLessThanOrEqual(space.width);
      expect(a.bottom).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(i + 1)) {
        const overlap =
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        expect(overlap).toBe(false);
      }
    });
  });

  it.each([LAPTOP, PHONE])('draws every line on the way to Poseidon', (space) => {
    const drawn = layOutTree(space).lines.map(({ id }) => id);
    for (const id of RELATIVE_IDS) {
      expect(drawn).toEqual(expect.arrayContaining(routeToPoseidon(id)));
    }
  });
});

describe('litWith', () => {
  it('lights the way from Athena to Poseidon and leaves the others dim', () => {
    const lit = litWith('athena');
    expect([...lit]).toEqual(expect.arrayContaining(['athena', 'zeus', 'poseidon', 'kronos']));
    expect(lit).not.toContain('medusa');
  });
});

describe('the opening picture', () => {
  it.each([LAPTOP, PHONE])('fills the screen', (space) => {
    const { left, top, width, scale } = framePicture(space);
    expect(left).toBeLessThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(0);
    expect(left + width).toBeGreaterThanOrEqual(space.width - 0.01);
    expect(top + 941 * scale).toBeGreaterThanOrEqual(space.height - 0.01);
  });

  it('only sends the gods who are in it to the tree', () => {
    const { spots } = layOutTree(LAPTOP);
    expect(flightFrom('zeus', spots.zeus, LAPTOP)).toMatch(/^translate/);
    expect(flightFrom('medusa', spots.medusa, LAPTOP)).toBeUndefined();
  });
});
