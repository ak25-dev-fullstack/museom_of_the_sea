/**
 * @module engine/replies
 *
 * Builds the replies for typed questions and `hear.*` choices (spec §6.4, §6.5, §11.1): the
 * `answer`, `alreadyTold`, `noMatch` and `list` texts, the `hear.<id>` choices, and the choices a
 * view keeps after typed text. Guide lines come from `templates.json`, picked by the turn's
 * seeded picker; facts are copied word for word, and a cause is only claimed through the source's
 * own Climate link (the `causeLead` line is added only when it is filled).
 */
import type { ChoiceView } from '@museum/shared';
import type { Fact } from '../content/schemas/fact.js';
import type { Picker } from './random.js';
import type { EngineContent } from './types.js';
import { factText, fill, SUGGESTION_COUNT, type ReplyParts } from './view.js';

/** Prefix of a choice that tells one listed event (§6.5 rule 5). */
export const HEAR_PREFIX = 'hear.';

/**
 * The `hear.*` choice id for an event: `hear.` plus the event id in lowercase.
 *
 * @example hearChoiceId('CL-2020-058') === 'hear.cl-2020-058'
 * @param eventId - An event id.
 * @returns The choice id.
 */
export function hearChoiceId(eventId: string): string {
  return `${HEAR_PREFIX}${eventId.toLowerCase()}`;
}

/**
 * The event id a `hear.*` choice names.
 *
 * @example eventIdOfHear('hear.cl-2020-058') === 'CL-2020-058'
 * @param choiceId - A choice id.
 * @returns The event id in upper case, or `null` if it isn't a `hear.*` choice.
 */
export function eventIdOfHear(choiceId: string): string | null {
  return choiceId.startsWith(HEAR_PREFIX) ? choiceId.slice(HEAR_PREFIX.length).toUpperCase() : null;
}

/**
 * Choices without the `hear.*` ones: what a view goes back to after a `hear.*` choice, and what a
 * new list puts its own `hear.*` choices in front of (§6.5 rule 5 and rule "hear").
 *
 * @param choices - A view's choices.
 * @returns A new array without `hear.*` choices, in the same order.
 */
export function withoutHear(choices: readonly ChoiceView[]): ChoiceView[] {
  return choices.filter((c) => !c.id.startsWith(HEAR_PREFIX));
}

/**
 * The reply that tells an event in answer to a question or a `hear.*` choice (§6.4, §11.1).
 * The opener is one of the event category's openers.
 *
 * @param content - The room content.
 * @param fact - The event.
 * @param picker - The turn's seeded picker.
 * @returns An `answer` reply with the fact.
 */
export function answerReply(content: EngineContent, fact: Fact, picker: Picker): ReplyParts {
  const openers =
    content.templates.openers[fact.category as keyof typeof content.templates.openers];
  if (!openers) throw new Error(`No openers for category ${fact.category}`);
  return {
    kind: 'answer',
    text: factText(content, fact, picker.pick(openers), picker),
    facts: [fact],
  };
}

/**
 * The reply for an event already told (§6.4): "I have told you of this already", then the fact
 * again, built the same way as an answer.
 *
 * @param content - The room content.
 * @param fact - The event (the first candidate, or the exact name or `hear.*` event).
 * @param picker - The turn's seeded picker.
 * @returns An `alreadyTold` reply with the fact.
 */
export function alreadyToldReply(content: EngineContent, fact: Fact, picker: Picker): ReplyParts {
  return {
    kind: 'alreadyTold',
    text: factText(content, fact, picker.pick(content.templates.replies.alreadyTold), picker),
    facts: [fact],
  };
}

/**
 * The in-character reply when nothing matches (§6.4 rule "noMatch stays in character"): a line
 * that names the years 2020–2026 and the five exhibit titles (the content check makes sure
 * every line does), and exactly 3 suggestions picked by the seed.
 *
 * @param content - The room content.
 * @param picker - The turn's seeded picker.
 * @returns A `noMatch` reply with no facts.
 */
export function noMatchReply(content: EngineContent, picker: Picker): ReplyParts {
  return {
    kind: 'noMatch',
    text: picker.pick(content.templates.replies.noMatch),
    suggestions: picker.sample(content.templates.suggestions, SUGGESTION_COUNT),
  };
}

/**
 * The text of a list reply (§6.5 rule 4): `total` in digits and "in my records" (both in every
 * `list` line), the listed names word for word joined with "; ", and "and N more" when there are
 * more than the listed items (in every `listMore` line).
 *
 * @param content - The room content.
 * @param total - How many events match, told ones included.
 * @param items - The events named (at most 8).
 * @param picker - The turn's seeded picker.
 * @returns The reply text.
 */
export function listText(
  content: EngineContent,
  total: number,
  items: readonly Fact[],
  picker: Picker,
): string {
  const { replies } = content.templates;
  const names = items.map((f) => f.event).join('; ');
  let text = fill(picker.pick(replies.list), { total, items: names });
  if (total > items.length) {
    text += ` ${fill(picker.pick(replies.listMore), { more: total - items.length })}`;
  }
  return text;
}

/**
 * The reply to a list question (§6.5 rules 4–5): no facts, the `list` field, and one `hear.*`
 * choice per item (labelled with the Event name) in front of the view's usual choices.
 *
 * @param content - The room content.
 * @param total - How many events match.
 * @param items - The events named (at most 8).
 * @param usual - The view's usual choices (any older `hear.*` choices are dropped).
 * @param picker - The turn's seeded picker.
 * @returns A `list` reply.
 */
export function listReply(
  content: EngineContent,
  total: number,
  items: readonly Fact[],
  usual: readonly ChoiceView[],
  picker: Picker,
): ReplyParts {
  return {
    kind: 'list',
    text: listText(content, total, items, picker),
    list: {
      total,
      items: items.map((f) => ({ eventId: f.eventId, event: f.event, year: f.year })),
    },
    choices: [
      ...items.map((f) => ({ id: hearChoiceId(f.eventId), label: f.event })),
      ...withoutHear(usual),
    ],
  };
}
