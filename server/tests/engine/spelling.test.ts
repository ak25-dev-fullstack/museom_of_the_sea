import { describe, it, expect } from 'vitest';
import { loadAllContent } from '../../src/content/loadContent.js';
import { buildIndex } from '../../src/engine/bm25.js';
import {
  correctSpelling,
  correctWord,
  editDistance,
  titleWords,
} from '../../src/engine/spelling.js';

const index = buildIndex(loadAllContent().entries);
const names = titleWords(index);

describe('editDistance', () => {
  it('counts one edit for a wrong, missing, extra or swapped letter', () => {
    expect(editDistance('titanik', 'titanic')).toBe(1);
    expect(editDistance('atheena', 'athena')).toBe(1);
    expect(editDistance('medsa', 'medusa')).toBe(1);
    expect(editDistance('posiedon', 'poseidon')).toBe(1);
    expect(editDistance('zeus', 'zeus')).toBe(0);
    expect(editDistance('president', 'present')).toBe(2);
  });
});

describe('correctWord', () => {
  it.each([
    ['posiedon', 'poseidon'],
    ['titanik', 'titanic'],
    ['meduza', 'medusa'],
    ['minotuar', 'minotaur'],
    ['atheena', 'athena'],
  ])('corrects "%s" to "%s"', (word, name) => {
    expect(correctWord(word, index, names)).toBe(name);
  });

  it('leaves known, short and far-off words alone (guard)', () => {
    expect(correctWord('iceberg', index, names)).toBeNull();
    expect(correctWord('zeuz', index, names)).toBe('zeus');
    expect(correctWord('sae', index, names)).toBeNull();
    expect(correctWord('president', index, names)).toBeNull();
    expect(correctWord('homework', index, names)).toBeNull();
  });
});

describe('correctSpelling', () => {
  it('corrects the misspelt names in a question', () => {
    expect(correctSpelling(index, 'Who is Posiedon?')).toBe('who is poseidon');
  });

  it('is null when nothing needs correcting', () => {
    expect(correctSpelling(index, 'Tell me about the Titanic')).toBeNull();
    expect(correctSpelling(index, 'How do I bake a cake?')).toBeNull();
  });
});
