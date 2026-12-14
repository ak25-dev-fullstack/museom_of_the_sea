import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { classify, evaluate, parseQuestions } from '../../src/eval/evaluate.js';
import { loadAllContent } from '../../src/content/loadContent.js';

describe('classify', () => {
  it('names each of the four outcomes', () => {
    expect(classify('god_zeus', 'god_zeus')).toBe('correct');
    expect(classify(null, null)).toBe('correct');
    expect(classify('god_zeus', 'god_hera')).toBe('wrongEntry');
    expect(classify('god_zeus', null)).toBe('missed');
    expect(classify(null, 'god_zeus')).toBe('falseMatch');
  });
});

describe('evaluate', () => {
  const questions = [
    { text: 'Zeus?', expect: 'god_zeus' },
    { text: 'Hera?', expect: 'god_hera' },
    { text: 'Cake?', expect: null },
    { text: 'Joke?', expect: null },
  ];
  const fakeAnswers: Record<string, string | null> = {
    'Zeus?': 'god_zeus',
    'Hera?': null,
    'Cake?': null,
    'Joke?': 'god_hermes',
  };

  it('counts each outcome and works out the score', () => {
    const report = evaluate(questions, (text) => fakeAnswers[text] ?? null);
    expect(report.total).toBe(4);
    expect(report.counts).toEqual({ correct: 2, wrongEntry: 0, missed: 1, falseMatch: 1 });
    expect(report.score).toBe(50);
  });

  it('lists only the failures, with what was expected and what came back', () => {
    const report = evaluate(questions, (text) => fakeAnswers[text] ?? null);
    expect(report.failures).toEqual([
      { text: 'Hera?', expected: 'god_hera', got: null, outcome: 'missed' },
      { text: 'Joke?', expected: null, got: 'god_hermes', outcome: 'falseMatch' },
    ]);
  });

  it('gives a score of 0, not NaN, for an empty list', () => {
    expect(evaluate([], () => null).score).toBe(0);
  });
});

describe('parseQuestions', () => {
  it('accepts an entry id or null as the expected answer', () => {
    const data = {
      questions: [
        { text: 'Zeus?', expect: 'god_zeus' },
        { text: 'Cake?', expect: null },
      ],
    };
    expect(parseQuestions(data)).toHaveLength(2);
  });

  it('rejects a missing list, empty text or a wrong expect value', () => {
    expect(() => parseQuestions({})).toThrow(/questions/);
    expect(() => parseQuestions({ questions: [{ text: ' ', expect: null }] })).toThrow(/text/);
    expect(() => parseQuestions({ questions: [{ text: 'Zeus?', expect: 3 }] })).toThrow(/expect/);
  });
});

describe('the real question files', () => {
  const ids = new Set(loadAllContent().entries.map((entry) => entry.id));

  for (const fileName of ['questions.json', 'heldout.json']) {
    it(`${fileName} only expects entry ids that exist`, () => {
      const path = new URL(`../../eval/${fileName}`, import.meta.url);
      const questions = parseQuestions(JSON.parse(readFileSync(path, 'utf8')));
      const unknown = questions.filter((q) => q.expect !== null && !ids.has(q.expect));
      expect(unknown).toEqual([]);
    });
  }
});
