import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  classify,
  evaluate,
  EXPECTED_KINDS,
  parseQuestions,
  replyResult,
} from '../../src/eval/evaluate.js';
import { loadAllContent } from '../../src/content/loadContent.js';
import { answerMessage } from '../../src/services/chatService.js';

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
  const known = new Set([...loadAllContent().entries.map((entry) => entry.id), ...EXPECTED_KINDS]);

  for (const fileName of ['questions.json', 'heldout.json', 'coverage.json']) {
    it(`${fileName} only expects entry ids that exist, or a known kind`, () => {
      const path = new URL(`../../eval/${fileName}`, import.meta.url);
      const questions = parseQuestions(JSON.parse(readFileSync(path, 'utf8')));
      const unknown = questions
        .flatMap((q) => (q.expect === null ? [] : [q.expect].flat()))
        .filter((value) => !known.has(value));
      expect(unknown).toEqual([]);
    });
  }
});

describe('classify with a list or a kind', () => {
  it('accepts any entry in a list', () => {
    expect(classify(['god_zeus', 'god_hades'], 'god_hades')).toBe('correct');
    expect(classify(['god_zeus', 'god_hades'], 'god_hera')).toBe('wrongEntry');
    expect(classify(['god_zeus', 'god_hades'], null)).toBe('missed');
  });

  it('compares a kind like an entry id', () => {
    expect(classify('smallTalk', 'smallTalk')).toBe('correct');
    expect(classify('smallTalk', 'god_zeus')).toBe('wrongEntry');
    expect(classify(null, 'help')).toBe('falseMatch');
  });
});

describe('replyResult', () => {
  it('gives the entry id, null for "not found", or the kind', () => {
    expect(replyResult(answerMessage('Tell me about the Titanic', 'learning'))).toBe(
      'rms_titanic_solas_1912',
    );
    expect(replyResult(answerMessage('How do I bake a cake?', 'learning'))).toBeNull();
    expect(replyResult(answerMessage('Thank you', 'learning'))).toBe('smallTalk');
  });
});

describe('evaluate: groups', () => {
  it('scores each group, in the order groups first appear', () => {
    const report = evaluate(
      [
        { text: 'Zeus?', expect: 'god_zeus', group: 'Names' },
        { text: 'Cake?', expect: null, group: 'Off-topic' },
        { text: 'Hera?', expect: 'god_hera', group: 'Names' },
        { text: 'No group', expect: null },
      ],
      (text) => (text === 'Zeus?' ? 'god_zeus' : null),
    );
    expect(report.groups).toEqual([
      { group: 'Names', total: 2, correct: 1 },
      { group: 'Off-topic', total: 1, correct: 1 },
    ]);
  });
});

describe('parseQuestions: lists, kinds and groups', () => {
  it('accepts a list of ids, a kind and a group', () => {
    const questions = parseQuestions({
      questions: [
        { text: 'Tsunamis?', expect: ['tohoku_tsunami_2011', 'indian_ocean_tsunami_2004'] },
        { text: 'Thanks', expect: 'smallTalk', group: 'Small talk' },
      ],
    });
    expect(questions[1]).toEqual({ text: 'Thanks', expect: 'smallTalk', group: 'Small talk' });
  });

  it('rejects an empty list, a list with a blank id or a blank group', () => {
    expect(() => parseQuestions({ questions: [{ text: 'A', expect: [] }] })).toThrow(/expect/);
    expect(() => parseQuestions({ questions: [{ text: 'A', expect: ['god_zeus', ''] }] })).toThrow(
      /expect/,
    );
    expect(() => parseQuestions({ questions: [{ text: 'A', expect: null, group: ' ' }] })).toThrow(
      /group/,
    );
  });
});
