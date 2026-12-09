import { describe, it, expect } from 'vitest';
import { tokenise } from '../../../src/engine/tokenise.js';

describe('tokenise', () => {
  it('lowercases words and removes punctuation', () => {
    expect(tokenise('Cretan BULL!')).toEqual(['cretan', 'bull']);
  });

  it('drops stop words like "the" and "about"', () => {
    expect(tokenise('Tell me about the Cretan Bull')).toEqual(['cretan', 'bull']);
  });

  it('splits hyphenated words and keeps numbers', () => {
    expect(tokenise('Clarion-Clipperton 2025')).toEqual(['clarion', 'clipperton', '2025']);
  });

  it('returns an empty list for empty, blank or punctuation-only text', () => {
    expect(tokenise('')).toEqual([]);
    expect(tokenise('   ')).toEqual([]);
    expect(tokenise('!???')).toEqual([]);
  });
});
