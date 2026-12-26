import { describe, expect, it } from 'vitest';
import { answerMessage } from '../../src/services/chatService.js';
import { afterIntroduction } from '../../src/services/introductions.js';
import { INTRODUCTION_LEAD, SMALL_TALK_REPLIES } from '../../src/services/selfReplies.js';

describe('afterIntroduction', () => {
  it.each([
    ['hi my name is Anna, how are you?', 'how are you?'],
    ['My name is Sam. Who is Zeus?', 'Who is Zeus?'],
    ['my name is sam who is zeus', 'who is zeus'],
    ["Hello, I'm Anna, who is Medusa?", 'who is Medusa?'],
    ['I am Anna', ''],
    ['my name is Mary Jane', ''],
  ])('"%s" -> "%s"', (text, rest) => expect(afterIntroduction(text)).toBe(rest));

  it.each([
    "I'm lost",
    "I'm Bored",
    'I am a student, who is Zeus?',
    'What is your name?',
    'I am scared',
  ])('is null for "%s" (guard)', (text) => expect(afterIntroduction(text)).toBeNull());
});

describe('answers after an introduction', () => {
  it('answers small talk and questions', () => {
    const hello = answerMessage('hi my name is Anna, how are you?', 'learning');
    expect(hello.kind).toBe('smallTalk');
    expect(hello.text).toBe(
      `${INTRODUCTION_LEAD.learning} ${SMALL_TALK_REPLIES.howAreYou.learning}`,
    );
    expect(answerMessage('My name is Sam, who is Zeus?', 'learning').citation?.entryId).toBe(
      'god_zeus',
    );
  });

  it('never repeats the name', () => {
    expect(answerMessage("I'm Anna", 'immersion').text).not.toContain('Anna');
  });
});
