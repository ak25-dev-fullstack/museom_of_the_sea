import { describe, expect, it } from 'vitest';
import { getContent } from '../../src/content/loadContent.js';
import { answerMessage } from '../../src/services/chatService.js';

describe('entries for common visitor questions', () => {
  it.each([
    ['Tell me about the Odyssey', 'god_odysseus'],
    ['Who is Odysseus?', 'god_odysseus'],
    ['Did you sink Atlantis?', 'atlantis_plato_legend'],
    ['What causes tides?', 'ocean_tides_moon'],
    ['What causes waves?', 'ocean_tides_moon'],
    ['Why is the sea salty?', 'ocean_salt_origin'],
    ['shark', 'shark_ray_population_crash'],
    ['Who is the goddess of wisdom?', 'god_athena'],
    ['What is the deepest part of the ocean?', 'trieste_mariana_trench_1960'],
  ])('"%s" -> %s', (text, id) =>
    expect(answerMessage(text, 'learning').citation?.entryId).toBe(id),
  );

  it('still answers Polyphemus with his own entry (guard)', () => {
    expect(answerMessage('Who is Polyphemus?', 'learning').citation?.entryId).toBe(
      'creature_polyphemus',
    );
  });
});

describe('Immersion lines name who they are about', () => {
  it.each([
    ['god_kronos', 'Kronos'],
    ['god_zeus', 'Zeus'],
    ['god_hera', 'Hera'],
    ['god_demeter', 'Demeter'],
    ['god_hestia', 'Hestia'],
    ['god_athena', 'Athena'],
    ['god_artemis', 'Artemis'],
    ['god_ares', 'Ares'],
    ['god_dionysus', 'Dionysus'],
    ['creature_scylla', 'Scylla'],
    ['creature_sirens', 'Sirens'],
    ['creature_minotaur', 'Minotaur'],
    ['rms_titanic_solas_1912', 'Titanic'],
  ])('%s says "%s"', (id, name) => {
    const entry = getContent().entries.find((item) => item.id === id);
    expect(entry?.poseidonDialogue).toContain(name);
  });
});
