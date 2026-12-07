/**
 * Suggested questions (change R3): each rule on its own, the calming option by mood, dead ends,
 * and that the function is pure. Sending suggestions back through the API is in
 * tests/api/replay.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { loadLore, newSessionState, type SessionState } from '../../src/models/storage.js';
import { buildIndex } from '../../src/services/bm25Service.js';
import { respond } from '../../src/services/conversationService.js';
import {
  CALMING_SUGGESTION,
  MAX_SUGGESTIONS,
  suggest,
  tellMeAbout,
  TELL_ME_MORE,
  topicOrder,
} from '../../src/services/suggestionService.js';

const lore = loadLore();
const index = buildIndex(lore.entries);
const CORAL = 'cl_2025_001_biggest_coral_bleaching';

/** Sends messages one after another and returns the final state and the last reply. */
function converse(messages: string[], start: SessionState = newSessionState()) {
  let state = start;
  let step = '';
  for (const text of messages) {
    const result = respond(index, state, text);
    state = result.state;
    step = result.reply.step;
  }
  return { state, step };
}

function entry(id: string) {
  const found = lore.byId.get(id);
  if (!found) throw new Error(`no entry ${id}`);
  return found;
}

describe('topicOrder', () => {
  it('lists every topic once, alternating myth and history', () => {
    const order = topicOrder(index);
    const kindOf = (topic: string) => lore.entries.find((e) => e.topic === topic)?.kind;

    expect(new Set(order)).toEqual(new Set(lore.entries.map((e) => e.topic)));
    expect(order).toHaveLength(new Set(order).size);
    expect(order.slice(0, 4).map(kindOf)).toEqual(['myth', 'history', 'myth', 'history']);
  });
});

describe('suggest: rule 1, "Tell me more"', () => {
  it('comes first while the last entry has follow-up lines left', () => {
    const { state } = converse(['what about coral?']);

    expect(suggest(index, state)[0]).toBe(TELL_ME_MORE);
  });

  it('is gone once the lines are used up', () => {
    const { state } = converse(['what about coral?', 'why?', 'tell me more']);

    expect(suggest(index, state)).not.toContain(TELL_ME_MORE);
  });

  it('is not offered for an entry with no follow-up lines', () => {
    const { state } = converse(['tell me about the Torrey Canyon oil spill']);

    expect(entry(state.lastEntryId ?? '').followUps).toEqual([]);
    expect(suggest(index, state)).not.toContain(TELL_ME_MORE);
  });
});

describe('suggest: rule 2, an unseen related entry', () => {
  it('offers the first related entry not seen yet, right after "Tell me more"', () => {
    const { state } = converse(['what about coral?']);
    const related = entry(entry(CORAL).related[0] ?? '');

    expect(suggest(index, state)[1]).toBe(tellMeAbout(related));
  });

  it('skips a related entry already seen', () => {
    const [first, second] = entry(CORAL).related;
    const { state } = converse(['what about coral?'], {
      ...newSessionState(),
      seenEntryIds: [first ?? ''],
    });

    expect(suggest(index, state)).not.toContain(tellMeAbout(entry(first ?? '')));
    expect(suggest(index, state)[1]).toBe(tellMeAbout(entry(second ?? '')));
  });
});

describe('suggest: rule 3, untouched topics', () => {
  it('gives a new visitor one entry from each of the first three topics', () => {
    const firstOf = (topic: string) => lore.entries.find((e) => e.topic === topic);
    const expected = topicOrder(index)
      .slice(0, 3)
      .map((topic) => tellMeAbout(firstOf(topic) ?? entry('')));

    expect(suggest(index, newSessionState())).toEqual(expected);
  });

  it('skips a topic once any entry of it is seen', () => {
    // A topic with more than one entry, seen through its second entry only.
    const firstTopic = topicOrder(index).find(
      (topic) => lore.entries.filter((e) => e.topic === topic).length > 1,
    );
    const seen = lore.entries.filter((e) => e.topic === firstTopic)[1];
    const state = { ...newSessionState(), seenEntryIds: [seen?.id ?? ''] };
    const offeredTopics = suggest(index, state).map(
      (text) => lore.entries.find((e) => tellMeAbout(e) === text)?.topic,
    );

    expect(offeredTopics).not.toContain(firstTopic);
  });

  it('falls back to unseen entries of touched topics once every topic is touched', () => {
    const onePerTopic = topicOrder(index).map(
      (topic) => lore.entries.find((e) => e.topic === topic)?.id ?? '',
    );
    const state = { ...newSessionState(), seenEntryIds: onePerTopic };
    const suggestions = suggest(index, state);

    expect(suggestions).toHaveLength(MAX_SUGGESTIONS);
    for (const id of onePerTopic) expect(suggestions).not.toContain(tellMeAbout(entry(id)));
  });

  it('offers nothing but follow-ups once every entry has been told', () => {
    const state = { ...newSessionState(), seenEntryIds: lore.entries.map((e) => e.id) };

    expect(suggest(index, state)).toEqual([]);
  });
});

describe('suggest: rule 4, the calming option', () => {
  it.each([2, 1] as const)('is offered last at patience %i, within 3 suggestions', (patience) => {
    const { state } = converse(['what about coral?'], { ...newSessionState(), patience });
    const suggestions = suggest(index, state);

    expect(suggestions).toHaveLength(MAX_SUGGESTIONS);
    expect(suggestions.at(-1)).toBe(CALMING_SUGGESTION);
    expect(suggestions[0]).toBe(TELL_ME_MORE);
  });

  it('is not offered while Poseidon is calm', () => {
    expect(suggest(index, newSessionState())).not.toContain(CALMING_SUGGESTION);
  });

  it('gives a locked-out visitor no suggestions at all', () => {
    const locked = { ...newSessionState(), patience: 0 as const, isLocked: true };

    expect(suggest(index, locked)).toEqual([]);
  });
});

describe('suggest: dead ends still come with suggestions', () => {
  it.each([
    [
      '"That is all I will say of …"',
      ['what about coral?', 'why?', 'more', 'more'],
      'noMoreFollowUps',
    ],
    ['"another of what?"', ['another one'], 'nothingToFollow'],
    ['"of what would you hear more?"', ['tell me more'], 'nothingToFollow'],
    ['the out-of-scope reply', ['how to bake a cake'], 'outOfScope'],
    ['a reminder', ['Who is Polyphemus?'], 'reminder'],
  ])('%s', (_label, messages, step) => {
    // For the reminder, every entry that mentions Polyphemus has been told already.
    const told = lore.entries.filter((e) => /polyphemus/i.test(JSON.stringify(e))).map((e) => e.id);
    const start = step === 'reminder' ? { ...newSessionState(), seenEntryIds: told } : undefined;
    const result = converse(messages, start);

    expect(result.step).toBe(step);
    expect(suggest(index, result.state).length).toBeGreaterThan(0);
  });
});

describe('suggest is pure', () => {
  it('never changes the state and gives the same list for the same state', () => {
    const { state } = converse(['what about coral?', 'another one']);
    const before = structuredClone(state);

    expect(suggest(index, state)).toEqual(suggest(index, state));
    expect(state).toEqual(before);
  });

  it('never offers more than 3 or the same one twice', () => {
    for (const patience of [3, 2, 1] as const) {
      const { state } = converse(['what about coral?'], { ...newSessionState(), patience });
      const suggestions = suggest(index, state);

      expect(suggestions.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
      expect(new Set(suggestions).size).toBe(suggestions.length);
    }
  });
});
