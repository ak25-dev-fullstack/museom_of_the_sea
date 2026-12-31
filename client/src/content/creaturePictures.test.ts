import { describe, expect, it } from 'vitest';
import creatures from '../../../server/src/data/mythological-creatures.json';
import { findCreaturePicture, PICTURED_ENTRY_IDS } from './creaturePictures';

/** The picture files that exist. Nothing is loaded. */
const FILES = Object.keys(import.meta.glob('/public/images/creatures/*.jpg'));

describe('creature pictures', () => {
  it('has one for every creature in the museum, and no others', () => {
    const ids = creatures.entries.map((entry) => entry.id);
    expect([...PICTURED_ENTRY_IDS].sort()).toEqual([...ids].sort());
  });

  it.each(PICTURED_ENTRY_IDS)('has a file for %s', (id) => {
    expect(FILES).toContain(`/public${findCreaturePicture(id)?.src}`);
  });

  it.each([undefined, 'god_zeus', 'toString'])('finds nothing for %s', (id) => {
    expect(findCreaturePicture(id)).toBeNull();
  });
});
