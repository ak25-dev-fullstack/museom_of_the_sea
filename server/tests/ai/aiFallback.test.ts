import { describe, it, expect, vi } from 'vitest';
import {
  MAX_AI_ANSWER_LENGTH,
  aiReply,
  parseAiAnswer,
  withAiFallback,
  type AskClaude,
} from '../../src/ai/aiFallback.js';
import { respond } from '../../src/services/chatService.js';

const notFound = respond('Why is the ocean blue?', 'learning');
const question = { text: 'Why is the ocean blue?', mode: 'learning' as const };

describe('parseAiAnswer', () => {
  it('accepts an object with onTopic and answer, and trims the answer', () => {
    expect(parseAiAnswer({ onTopic: true, answer: ' Deep. ' })).toEqual({
      onTopic: true,
      answer: 'Deep.',
    });
  });

  it.each([null, 'text', {}, { onTopic: 'yes', answer: 'x' }, { onTopic: true }])(
    'rejects %j',
    (value) => {
      expect(parseAiAnswer(value)).toBeNull();
    },
  );
});

describe('aiReply', () => {
  it('makes an "ai" reply with no citation', () => {
    expect(
      aiReply({ onTopic: true, answer: 'Rivers carry salt into the sea.' }, 'immersion'),
    ).toEqual({
      mode: 'immersion',
      kind: 'ai',
      text: 'Rivers carry salt into the sea.',
      matched: false,
      citation: null,
    });
  });

  it('shows nothing for off-topic, empty or too-long answers', () => {
    expect(aiReply({ onTopic: false, answer: 'Paris.' }, 'learning')).toBeNull();
    expect(aiReply({ onTopic: true, answer: '' }, 'learning')).toBeNull();
    const long = 'a'.repeat(MAX_AI_ANSWER_LENGTH + 1);
    expect(aiReply({ onTopic: true, answer: long }, 'learning')).toBeNull();
    expect(aiReply(null, 'learning')).toBeNull();
  });
});

describe('withAiFallback', () => {
  it('uses the AI answer for a "not found" reply, keeping the suggestions', async () => {
    expect(notFound.reply.kind).toBe('notFound');
    const ask: AskClaude = async () => ({
      onTopic: true,
      answer: 'Rivers carry salt from rocks into the sea.',
    });
    const result = await withAiFallback(notFound, question, ask);
    expect(result.reply.kind).toBe('ai');
    expect(result.reply.text).toBe('Rivers carry salt from rocks into the sea.');
    expect(result.suggestions).toEqual(notFound.suggestions);
  });

  it('keeps the "not found" reply when the question is off topic', async () => {
    const ask: AskClaude = async () => ({ onTopic: false, answer: 'Paris.' });
    expect(await withAiFallback(notFound, question, ask)).toBe(notFound);
  });

  it('keeps the "not found" reply when Claude fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ask: AskClaude = async () => {
      throw new Error('network down');
    };
    expect(await withAiFallback(notFound, question, ask)).toBe(notFound);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it('never asks Claude when an entry, small talk, help or an insult answered (guard)', async () => {
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'x' }));
    for (const text of ['Who is Zeus?', 'Hello', 'Help', 'You are stupid']) {
      const response = respond(text, 'learning');
      expect(await withAiFallback(response, { text, mode: 'learning' }, ask)).toBe(response);
    }
    expect(ask).not.toHaveBeenCalled();
  });

  it('does nothing when the fallback is off (guard)', async () => {
    expect(await withAiFallback(notFound, question, null)).toBe(notFound);
  });
});
