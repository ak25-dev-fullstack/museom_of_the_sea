/**
 * Content rules for the lore data (change R1 in docs/CONVERSATION_REWORK.md). The loader already
 * checks the shape; these tests check what a schema can't: labels, sources and numbers.
 */
import { describe, expect, it } from 'vitest';
import { loadLore } from '../../src/models/storage.js';
import missing from './missing-citation-urls.json' with { type: 'json' };

const lore = loadLore();
const missingUrlIds = new Set(missing.entryIds);

/** Every number in a text, without thousands commas: "1,000 and 4.5" → ["1000", "4.5"]. */
function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) =>
    n.replace(/,/g, '').replace(/\.$/, ''),
  );
}

describe('lore content', () => {
  it('labels every entry as myth or history', () => {
    const unlabelled = lore.entries.filter((e) => e.kind !== 'myth' && e.kind !== 'history');

    expect(unlabelled.map((e) => e.id)).toEqual([]);
  });

  it('has unique ids', () => {
    const ids = lore.entries.map((e) => e.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only relates entries that exist', () => {
    const dangling = lore.entries.flatMap((e) =>
      e.related.filter((id) => !lore.byId.has(id)).map((id) => `${e.id} → ${id}`),
    );

    expect(dangling).toEqual([]);
  });

  it('never changes a number: every number Poseidon says is in the fact', () => {
    const changed = lore.entries.flatMap((e) => {
      const factNumbers = new Set(numbersIn(e.historicalContext));
      const spoken = [e.poseidonDialogue, ...e.followUps].join(' ');
      return numbersIn(spoken)
        .filter((n) => !factNumbers.has(n))
        .map((n) => `${e.id}: ${n}`);
    });

    expect(changed).toEqual([]);
  });

  describe('citation links', () => {
    const withoutUrl = lore.entries.filter((e) => !e.citations.some((c) => c.url !== undefined));

    it('gives every entry a citation with a URL, or lists it as still missing one', () => {
      const unlisted = withoutUrl.filter((e) => !missingUrlIds.has(e.id)).map((e) => e.id);

      console.info(
        `[content check] ${withoutUrl.length} of ${lore.entries.length} entries still need a citation URL ` +
          '(see tests/content/missing-citation-urls.json)',
      );
      expect(unlisted).toEqual([]);
    });

    it('keeps the missing-URL list current (remove an id once its entry has a URL)', () => {
      const stale = [...missingUrlIds].filter((id) => {
        const entry = lore.byId.get(id);
        return entry === undefined || entry.citations.some((c) => c.url !== undefined);
      });

      expect(stale).toEqual([]);
    });
  });
});
