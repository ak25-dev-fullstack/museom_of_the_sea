import { describe, it, expect } from 'vitest';
import { loadAllContent } from '../../src/content/loadContent.js';
import { buildIndex } from '../../src/engine/bm25.js';
import { answerMessage, respond } from '../../src/services/chatService.js';
import {
  FEATURED_SEA_IDS,
  STARTER_ENTRY_IDS,
  SUGGESTION_COUNT,
  entriesNext,
  isOffered,
  shortTitle,
  suggestionFor,
} from '../../src/services/suggestions.js';

const entries = loadAllContent().entries;
const index = buildIndex(entries);

describe('shortTitle', () => {
  it('drops brackets from a title', () => {
    expect(shortTitle('Aphrodite (Venus)')).toBe('Aphrodite');
    expect(shortTitle('The Exxon Valdez Oil Spill (1989)')).toBe('The Exxon Valdez Oil Spill');
    expect(shortTitle('Triton, Herald of the Sea')).toBe('Triton, Herald of the Sea');
  });
});

describe('suggestionFor', () => {
  it.each([
    ['creature_medusa', 'Tell me about Medusa'],
    ['god_aphrodite', 'Tell me about Aphrodite'],
    ['creature_sirens', 'Tell me about the Sirens'],
    ['ocean_salt_origin', 'Why is the sea salty?'],
  ])('asks for %s in a few words', (id, question) => {
    expect(suggestionFor(entries.find((entry) => entry.id === id)!)).toBe(question);
  });

  it.each(entries.map((entry) => [entry.id, entry] as const))(
    'is answered by its own entry: %s',
    (id, entry) => {
      expect(answerMessage(suggestionFor(entry), 'learning', index).citation?.entryId).toBe(id);
    },
  );

  // A chip is clicked right after another answer, so it must not read as a follow-up to it.
  it.each(['learning', 'immersion'] as const)(
    'is answered by its own entry after any other answer in %s mode',
    (mode) => {
      const wrong = entries.flatMap((entry) =>
        entries
          .filter(
            (last) => respond(suggestionFor(entry), mode, index, last.id).entryId !== entry.id,
          )
          .map((last) => `${suggestionFor(entry)} (after ${last.id})`),
      );
      expect(wrong).toEqual([]);
    },
  );

  it('fits on a chip', () => {
    expect(entries.map(suggestionFor).filter((question) => question.length > 45)).toEqual([]);
  });
});

describe('respond', () => {
  it('suggests other entries on the same topic after an answer', () => {
    const { reply, suggestions } = respond('Who is Triton?', 'learning', index);
    expect(reply.citation?.entryId).toBe('god_triton');
    expect(suggestions).toHaveLength(SUGGESTION_COUNT);
    expect(suggestions).not.toContain('Tell me about Triton');
    for (const text of suggestions) {
      const next = answerMessage(text, 'learning', index).citation!.entryId;
      expect(entries.find((entry) => entry.id === next)?.topic).toBe('Sea Deities');
    }
  });

  it('gives the same suggestions in both modes', () => {
    expect(respond('Who is Triton?', 'immersion', index).suggestions).toEqual(
      respond('Who is Triton?', 'learning', index).suggestions,
    );
  });

  it('suggests the starter entries when nothing was answered', () => {
    const starters = STARTER_ENTRY_IDS.slice(0, SUGGESTION_COUNT).map((id) =>
      suggestionFor(entries.find((entry) => entry.id === id)!),
    );
    expect(respond('How do I bake a cake?', 'learning', index).suggestions).toEqual(starters);
    expect(respond('Hello', 'immersion', index).suggestions).toEqual(starters);
  });

  it('fills up a small topic with starters, never the entry just answered', () => {
    expect(respond('Who are you?', 'immersion', index).suggestions).toEqual([
      'Tell me about Medusa',
      'What happened to the Titanic?',
      'Tell me about Odysseus and the Odyssey',
    ]);
  });

  it('leaves out entries the visitor was already told about', () => {
    const ask = (told: string[]) =>
      respond('Who is Odysseus?', 'learning', index, null, Math.random, false, told).suggestions;
    expect(ask([])).toContain('Tell me about Aeolus');
    expect(ask(['god_aeolus'])).not.toContain('Tell me about Aeolus');
    expect(ask(['god_aeolus'])).toHaveLength(SUGGESTION_COUNT);
  });

  it('leaves them out after a reply that answered nothing too', () => {
    const told = ['god_poseidon', 'creature_medusa'];
    const { suggestions } = respond('Thanks', 'learning', index, null, Math.random, false, told);
    expect(suggestions).toHaveLength(SUGGESTION_COUNT);
    expect(suggestions).not.toContain('Tell me about Poseidon');
    expect(suggestions).not.toContain('Tell me about Medusa');
  });

  it('still suggests three entries once everything was told', () => {
    const told = entries.map((entry) => entry.id);
    const { suggestions } = respond(
      'Who is Triton?',
      'learning',
      index,
      null,
      Math.random,
      false,
      told,
    );
    expect(suggestions).toHaveLength(SUGGESTION_COUNT);
    expect(suggestions).not.toContain('Tell me about Triton');
  });

  it('suggests nothing after an insult (guard)', () => {
    expect(respond('You are stupid', 'immersion', index).suggestions).toEqual([]);
  });

  it('does not change the reply itself (guard)', () => {
    expect(respond('Who is Zeus?', 'learning', index).reply).toEqual(
      answerMessage('Who is Zeus?', 'learning', index),
    );
  });
});

describe('keeping the conversation on Poseidon', () => {
  const offered = entries.filter(isOffered);

  it('offers every god and creature, and nine sea entries that exist', () => {
    const sea = offered.filter((entry) => !/^(god|creature)_/.test(entry.id));
    expect(sea.map((entry) => entry.id).sort()).toEqual([...FEATURED_SEA_IDS].sort());
    expect(entries.length - offered.length).toBe(25);
  });

  it('suggests three offered entries after any answer, never the one just given', () => {
    for (const entry of entries) {
      const reply = answerMessage(suggestionFor(entry), 'learning', index);
      const next = entriesNext(reply, entry.id, index);
      expect(next, entry.id).toHaveLength(SUGGESTION_COUNT);
      expect(new Set(next).size, entry.id).toBe(SUGGESTION_COUNT);
      expect(next, entry.id).not.toContain(entry);
      expect(next.every(isOffered), entry.id).toBe(true);
    }
  });

  it('only surprises visitors with offered entries', () => {
    const ids = offered.map((_, i) => {
      const random = () => i / offered.length;
      return respond('Surprise me', 'learning', index, null, random).entryId;
    });
    expect(new Set(ids)).toEqual(new Set(offered.map((entry) => entry.id)));
  });

  // The starter questions in the client's ChatPage.
  it.each([
    ['Who are you, Poseidon?', 'god_poseidon'],
    ['Why did you punish Odysseus?', 'god_odysseus'],
    ['Tell me about Medusa', 'creature_medusa'],
    ['What has plastic done to your sea?', 'great_pacific_garbage_patch'],
  ])('answers the starter question "%s" in both modes', (question, id) => {
    expect(respond(question, 'learning', index).entryId).toBe(id);
    expect(respond(question, 'immersion', index).entryId).toBe(id);
  });
});
