import { describe, it, expect } from 'vitest';
import { loadAllContent } from '../../src/content/loadContent.js';
import { buildIndex } from '../../src/engine/bm25.js';
import {
  BROAD_CHOICES,
  BROAD_ENTRY_IDS,
  BROAD_TOPICS,
  HELP_PHRASES,
  HELP_TOPICS,
  broadWordText,
  helpTopic,
  wholeMessage,
} from '../../src/services/help.js';

const index = buildIndex(loadAllContent().entries);

describe('wholeMessage', () => {
  it('drops polite words from both ends', () => {
    expect(wholeMessage('Help, please!')).toBe('help');
    expect(wholeMessage('Poseidon, what can I ask you?')).toBe('what can i ask you');
  });
});

describe('helpTopic', () => {
  it.each([
    ['Help', 'whatCanIAsk'],
    ['What can I ask you?', 'whatCanIAsk'],
    ["I'm bored", 'whatCanIAsk'],
    ['What is Learning Mode?', 'modes'],
    ['Switch to immersion mode', 'modes'],
    ['Are you an AI?', 'aboutGuide'],
    ['Are you a real AI?', 'aboutGuide'],
    ['Are you human?', 'aboutGuide'],
    ['Am I talking to an AI?', 'aboutGuide'],
    ['Who made you?', 'aboutGuide'],
    ['Tell me more', 'followUp'],
    ['Why?', 'followUp'],
    ['What can I do to help the ocean?', 'helpTheOcean'],
  ])('finds "%s" as %s', (text, topic) => {
    expect(helpTopic(text)).toBe(topic);
  });

  it('needs the whole message, so questions that name something still search (guard)', () => {
    expect(helpTopic('Help me find Medusa')).toBeNull();
    expect(helpTopic('Tell me more about Medusa')).toBeNull();
    expect(helpTopic('Why did the Titanic sink?')).toBeNull();
    expect(helpTopic('Are you real?')).toBeNull();
  });

  it('keeps every phrase lowercase words only, in one topic', () => {
    const seen = new Set<string>();
    for (const topic of HELP_TOPICS) {
      for (const phrase of HELP_PHRASES[topic]) {
        expect(phrase).toBe(wholeMessage(phrase));
        expect(seen.has(phrase)).toBe(false);
        seen.add(phrase);
      }
    }
  });
});

describe('broadWordText', () => {
  it('lists real entry titles for a broad word', () => {
    const text = broadWordText('gods', 'learning', index);
    expect(text).toContain('Pick one to start:');
    const titles = index.entries.map((item) => item.entry.title);
    expect(titles.filter((title) => text!.includes(title))).toHaveLength(BROAD_CHOICES);
  });

  it.each(['the gods', 'Tell me about the gods', 'What are the gods?', 'Show me gods, please'])(
    'treats "%s" like "gods"',
    (text) => {
      expect(broadWordText(text, 'learning', index)).toBe(broadWordText('gods', 'learning', index));
    },
  );

  it('is null for anything but one broad word (guard)', () => {
    expect(broadWordText('Tell me about the gods of the sea', 'learning', index)).toBeNull();
    expect(broadWordText('Tell me about Medusa', 'learning', index)).toBeNull();
    expect(broadWordText('Who is Zeus?', 'learning', index)).toBeNull();
    expect(broadWordText('gods of the sea', 'learning', index)).toBeNull();
  });

  it('does not crash on a word JavaScript objects already have (guard)', () => {
    expect(broadWordText('constructor', 'learning', index)).toBeNull();
  });

  it.each(['goddess', 'goddesses'])('lists only goddesses for "%s"', (word) => {
    const text = broadWordText(word, 'learning', index);
    expect(text).toContain('Amphitrite (Salacia); Athena (Minerva); Demeter (Ceres); Aphrodite');
    expect(text).not.toContain('Zeus');
  });

  it('only names entries that exist', () => {
    const ids = new Set(index.entries.map((item) => item.entry.id));
    for (const list of Object.values(BROAD_ENTRY_IDS)) {
      for (const id of list) expect(ids.has(id)).toBe(true);
    }
  });

  it('only names topics that have entries', () => {
    const topics = new Set(index.entries.map((item) => item.entry.topic));
    for (const list of Object.values(BROAD_TOPICS)) {
      for (const topic of list) expect(topics.has(topic)).toBe(true);
    }
  });
});
