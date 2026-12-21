/**
 * @module services/care
 *
 * Messages where the visitor may be in danger, or is grieving. They come
 * before everything else: no temper, no lockout, no AI, no "not found" line.
 *
 * - danger: "I want to kill myself", "I'm drowning". The reply steps out of
 *   character in both modes and says where to get help.
 * - grief: "My grandfather drowned", "I feel sad". A short, kind line.
 *
 * Only first-person phrases count, so "Did Ajax kill himself?" is still a
 * question about a myth.
 */
import type { ChatMode } from '@museum/shared';

export type CareTopic = 'danger' | 'grief';

/** Phrases that mean danger wherever they are in the message. Lowercase, words only. */
export const DANGER_PHRASES: readonly string[] = [
  'kill myself', 'killing myself', 'end my life', 'ending my life', 'take my own life',
  'hurt myself', 'hurting myself', 'harm myself', 'harming myself', 'cut myself', 'drown myself',
  'i want to die', 'i wanna die', 'i want to be dead', 'i wish i was dead', 'i wish i were dead',
  'i don t want to live', 'i dont want to live', 'i do not want to live', 'i m suicidal',
  'im suicidal', 'i am suicidal', 'i feel suicidal', 'i m drowning', 'im drowning',
  'i am drowning', 'someone is drowning',
  'kill my self', 'killing my self', 'hurt my self', 'hurting my self', 'harm my self',
  'harming my self', 'cut my self', 'drown my self', 'i feel like dying',
  'i m thinking about suicide', 'im thinking about suicide', 'i am thinking about suicide',
  'i m thinking of suicide', 'im thinking of suicide', 'i am thinking of suicide',
  'i want to commit suicide', 'i wanna commit suicide',
]; // prettier-ignore

/** Whole messages that mean danger. Inside a question they may be about a myth. */
export const DANGER_MESSAGES: readonly string[] = ['suicidal', 'feeling suicidal', 'suicide'];

/** Whole messages that mean the visitor is sad. */
export const SAD_PHRASES: readonly string[] = [
  'i m sad', 'im sad', 'i am sad', 'i feel sad', 'i m so sad', 'i am so sad', 'i feel lonely',
  'i m lonely', 'i am lonely', 'i m depressed', 'i am depressed', 'i feel depressed',
  'i feel really sad', 'i m really sad', 'im really sad', 'i am really sad', 'i feel so sad',
  'i feel very sad', 'i m very sad', 'im very sad', 'i am very sad', 'im so sad',
]; // prettier-ignore

/** "My grandfather drowned at sea", "my best friend died". */
const LOSS = /^my (?:\w+ ){1,3}(?:died|drowned|passed away|was lost at sea)\b/;

/** The danger reply is the same in both modes: this is not the moment for a character. */
const DANGER_TEXT =
  'This matters more than the museum. If you or someone else is in danger right now, call 999 (or your local emergency number) or tell a member of staff. In the UK you can talk to Samaritans at any time, free, on 116 123. You do not have to face this alone.';

export const CARE_TEXT: Readonly<Record<CareTopic, Readonly<Record<ChatMode, string>>>> = {
  danger: { learning: DANGER_TEXT, immersion: DANGER_TEXT },
  grief: {
    learning:
      'I am sorry to hear that. Take your time. If it would help to talk to someone, a friend or a member of staff is a good place to start.',
    immersion:
      'Then I will lower my voice, and the waves with it. Even gods have wept into the sea. Stay as long as you wish, and do not carry it alone.',
  },
};

/** The kind of care a message needs, or null for every other message. */
export function careTopic(text: string): CareTopic | null {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');
  if (DANGER_PHRASES.some((phrase) => ` ${words} `.includes(` ${phrase} `))) return 'danger';
  if (DANGER_MESSAGES.includes(words)) return 'danger';
  if (SAD_PHRASES.includes(words) || LOSS.test(words)) return 'grief';
  return null;
}
