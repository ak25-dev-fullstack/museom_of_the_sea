import { describe, expect, it } from 'vitest';
import { captionAt, timeWords, type CaptionCue } from './captions';

const cues: CaptionCue[] = [
  { text: 'So.', start: 0, end: 1 },
  { text: 'ab cd', start: 2, end: 4 },
  { text: 'Come in.', start: 6, end: 8, newLine: true },
];

describe('timeWords', () => {
  it('groups phrases into lines, breaking where a phrase asks to', () => {
    const lines = timeWords(cues);
    expect(lines.map((l) => l.map((w) => w.text).join(' '))).toEqual(['So. ab cd', 'Come in.']);
  });

  it('starts each phrase on time and spaces its words by length', () => {
    const [first] = timeWords(cues);
    // "ab" and "cd" are the same length, so "cd" starts halfway through 2–4 s.
    expect(first?.map((w) => w.at)).toEqual([0, 2, 3]);
  });
});

describe('captionAt', () => {
  const lines = timeWords([{ text: 'Hush.', start: 0.5, end: 1 }, ...cues.slice(1)]);

  it('shows nothing before the first word', () => {
    expect(captionAt(lines, 0.2)).toBeNull();
  });

  it('reveals the words of a line one at a time', () => {
    expect(captionAt(lines, 0.5)).toEqual({ line: 0, shown: 1 });
    expect(captionAt(lines, 2.5)).toEqual({ line: 0, shown: 2 });
    expect(captionAt(lines, 3)).toEqual({ line: 0, shown: 3 });
  });

  it('keeps a line up until the next one starts', () => {
    expect(captionAt(lines, 5.9)).toEqual({ line: 0, shown: 3 });
    expect(captionAt(lines, 6)).toEqual({ line: 1, shown: 1 });
  });
});
