/**
 * @module services/apologies
 *
 * Spots an apology that says what it is for: "Sorry for calling you stupid",
 * "I'm so sorry I was rude". These contain rude words, so without this they
 * would count as another insult. Plain ones ("sorry") are small talk.
 *
 * "Sorry you're so stupid" and "sorry for calling you stupid, but you are"
 * are not apologies.
 */

const EXPLAINED_APOLOGY = new RegExp(
  '^(?:(?:i m|i am|im|so|very|really|truly|please|ok|oh|no|wait|poseidon|lord) )*' +
    '(?:sorry|(?:my )?apologies|i apologise|i apologize|apologise|apologize|forgive me) ' +
    '(?:about|for(?! you\\b)|(?:that )?i (?:called|said|was|insulted|offended|swore|got|made))\\b',
);

/** Whether the message apologises for something, and means it. */
export function isExplainedApology(text: string): boolean {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');
  return EXPLAINED_APOLOGY.test(words) && !/\b(?:but|not)\b/.test(words);
}
