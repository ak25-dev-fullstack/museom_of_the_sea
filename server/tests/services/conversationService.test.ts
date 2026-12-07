/**
 * The conversation layer (change R2): each step on its own, then that it is pure.
 * The replay conversation through the API is in tests/api/replay.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { loadLore, newSessionState, type SessionState } from '../../src/models/storage.js';
import { buildIndex } from '../../src/services/bm25Service.js';
import {
  ABOUT_SELF_PHRASES,
  ABOUT_SELF_STORY,
  ABOUT_SELF_TOPICS,
  ABOUT_SELF_WORDS,
  ACTION,
  ADDRESS,
  ANOTHER,
  asToken,
  FOLLOW_UP,
  SELF_WORDS,
  SMALL_TALK,
  TOPIC_NAMES,
} from '../../src/services/conversationPhrases.js';
import {
  ACTION_TOPIC,
  intentOf,
  NOTHING_LIKE_IT_REPLY,
  NOTHING_TO_FOLLOW_REPLY,
  OUT_OF_SCOPE_OPENINGS,
  outOfScopeReply,
  respond,
  SMALL_TALK_LINES,
} from '../../src/services/conversationService.js';
import { normalise } from '../../src/services/text.js';

const lore = loadLore();
const index = buildIndex(lore.entries);
const CORAL = 'cl_2025_001_biggest_coral_bleaching';

/** Sends messages one after another and returns every reply and the final state. */
function converse(messages: string[], start: SessionState = newSessionState()) {
  let state = start;
  const replies = messages.map((text) => {
    const result = respond(index, state, text);
    state = result.state;
    return result.reply;
  });
  return { replies, state };
}

describe('conversation phrases', () => {
  it('are all written already normalised', () => {
    const all = [
      ...Object.values(SMALL_TALK).flat(),
      ...FOLLOW_UP,
      ...ANOTHER,
      ...ACTION,
      ...ADDRESS,
      ...ABOUT_SELF_PHRASES,
    ];
    const notNormalised = all.filter((phrase) => normalise(phrase) !== phrase);

    expect(notNormalised).toEqual([]);
  });
});

describe('intentOf', () => {
  it.each([
    ['hi', 'smallTalk'],
    ['Hi, how are you?', 'smallTalk'],
    ['thanks, great Poseidon', 'smallTalk'],
    ['why?', 'followUp'],
    ['Why did that happen?', 'search'],
    ['ok, tell me more', 'followUp'],
    ['tell me more about coral', 'search'],
    ['another one please', 'another'],
    ['What can I do?', 'action'],
    ['I meant no offence, great Poseidon', 'smallTalk'],
    ['sorry, what about coral?', 'search'],
    ['what about coral?', 'search'],
    ['hi, who are you?', 'search'],
  ])('reads %j as %s', (text, kind) => {
    expect(intentOf(text).kind).toBe(kind);
  });

  it('answers "hi, how are you" as how-are-you, not as a greeting', () => {
    expect(intentOf('hi, how are you')).toEqual({ kind: 'smallTalk', group: 'howAreYou' });
  });
});

describe('respond: small talk', () => {
  it('answers without telling an entry or changing what was seen', () => {
    const { replies, state } = converse(['hello']);

    expect(replies[0]).toMatchObject({ step: 'smallTalk' });
    expect(replies[0]?.entry).toBeUndefined();
    expect(state.seenEntryIds).toEqual([]);
    expect(state.lastEntryId).toBeNull();
  });

  it('uses the lines of a group in turn, so "ok" twice gets two different lines', () => {
    const { replies } = converse(['ok', 'ok']);

    expect(replies[0]?.text).not.toBe(replies[1]?.text);
  });

  it('changes its tone with the mood', () => {
    const calm = respond(index, newSessionState(), 'hello').reply.text;
    const furious = respond(index, { ...newSessionState(), patience: 1 }, 'hello').reply.text;

    expect(furious).not.toBe(calm);
  });
});

describe('respond: apology (the calming suggestion)', () => {
  it.each([3, 2, 1] as const)('answers it with an apology line at patience %i', (patience) => {
    const reply = respond(
      index,
      { ...newSessionState(), patience },
      'I meant no offence, great Poseidon',
    ).reply;

    expect(reply.step).toBe('smallTalk');
    expect(
      SMALL_TALK_LINES.apology[patience === 3 ? 'calm' : patience === 2 ? 'agitated' : 'furious'],
    ).toContain(reply.text);
  });
});

describe('respond: follow-ups', () => {
  it('tells the next unused follow-up line of the last entry, with its kind', () => {
    const entry = lore.byId.get(CORAL);
    const { replies } = converse(['what about coral?', 'why?', 'tell me more']);

    expect(replies[0]?.entry?.id).toBe(CORAL);
    expect(replies[1]).toMatchObject({ step: 'followUp', text: entry?.followUps[0] });
    expect(replies[2]).toMatchObject({ step: 'followUp', text: entry?.followUps[1] });
    expect(replies[2]?.entry?.kind).toBe('history');
  });

  it('says it has nothing more once the lines run out', () => {
    const { replies } = converse(['what about coral?', 'why?', 'go on', 'more']);

    expect(replies[3]).toMatchObject({ step: 'noMoreFollowUps' });
    expect(replies[3]?.text).toContain('That is all I will say of');
  });

  it('asks what to follow when nothing has been told yet', () => {
    expect(converse(['tell me more']).replies[0]?.text).toBe(NOTHING_TO_FOLLOW_REPLY);
  });
});

describe('respond: another one', () => {
  it('tells the first related entry not seen yet', () => {
    const coral = lore.byId.get(CORAL);
    const { replies, state } = converse(['what about coral?', 'another one']);

    expect(replies[1]?.step).toBe('another');
    expect(replies[1]?.entry?.id).toBe(coral?.related[0]);
    expect(state.lastEntryId).toBe(coral?.related[0]);
  });

  it('asks "another of what?" when nothing has been told yet', () => {
    expect(converse(['another one']).replies[0]?.text).toBe(NOTHING_LIKE_IT_REPLY);
  });
});

describe('respond: what can I do', () => {
  it(`answers from ${ACTION_TOPIC}, a new entry each time`, () => {
    const { replies } = converse(['what can I do?', 'how can I help?']);

    expect(replies.map((r) => r.entry?.topic)).toEqual([ACTION_TOPIC, ACTION_TOPIC]);
    expect(replies[0]?.entry?.id).not.toBe(replies[1]?.entry?.id);
  });
});

describe('respond: search', () => {
  it('skips entries already seen and takes the next-best hit', () => {
    const { replies } = converse(['what about coral?', 'what about coral?']);

    expect(replies[1]?.step).toBe('search');
    expect(replies[1]?.entry?.id).not.toBe(CORAL);
  });

  it('gives a short reminder, never the full text again, once every hit is seen', () => {
    const query = 'Who is Polyphemus?';
    const hits = lore.entries.filter((e) => /polyphemus/i.test(JSON.stringify(e)));
    const start = { ...newSessionState(), seenEntryIds: hits.map((e) => e.id) };
    const { replies } = converse([query], start);

    expect(replies[0]?.step).toBe('reminder');
    expect(replies[0]?.text).toContain('I have already spoken of');
    expect(replies[0]?.entry?.kind).toBeDefined();
  });

  it('gives the out-of-scope reply (R4) when nothing matches', () => {
    const reply = converse(['how to bake a cake']).replies[0];

    expect(reply?.step).toBe('outOfScope');
    expect(reply?.entry).toBeUndefined();
    expect(reply?.text.startsWith(OUT_OF_SCOPE_OPENINGS.calm)).toBe(true);
  });

  it.each([
    ['calm', 3],
    ['agitated', 2],
    ['furious', 1],
  ] as const)(
    'gives the out-of-scope reply in the %s mood, naming 2 or 3 topics',
    (mood, patience) => {
      const reply = respond(index, { ...newSessionState(), patience }, 'how to bake a cake').reply;
      const named = Object.values(TOPIC_NAMES).filter((name) => reply.text.includes(name));

      expect(reply.text.startsWith(OUT_OF_SCOPE_OPENINGS[mood])).toBe(true);
      expect(named.length).toBeGreaterThanOrEqual(2);
      expect(named.length).toBeLessThanOrEqual(3);
    },
  );

  it('lists topics as "a, b or c"', () => {
    expect(outOfScopeReply('calm', ['Sea Deities', 'Ancient Sea', 'Olympian Gods'])).toBe(
      `${OUT_OF_SCOPE_OPENINGS.calm} Ask me instead of the gods of the sea, the ancient sea or ` +
        'the gods of Olympus.',
    );
  });

  it('answers the known BM25 misses from step 6a', () => {
    const { replies } = converse(['what is happening to the sea?', 'is it getting worse?']);

    expect(replies[0]?.entry?.id).toBe('the_changing_sea_overview');
    expect(replies[1]?.entry?.id).toBe('accelerated_sea_level_rise');
  });
});

describe('respond: about Poseidon himself', () => {
  const entryIds = new Set(lore.entries.map((entry) => entry.id));

  it('points every topic word and story step at an entry in the lore', () => {
    const ids = [...Object.values(ABOUT_SELF_TOPICS).flat(), ...ABOUT_SELF_STORY];
    expect(ids.filter((id) => !entryIds.has(id))).toEqual([]);
  });

  it('stores every word as tokenize leaves it', () => {
    const words = [...SELF_WORDS, ...ABOUT_SELF_WORDS, ...Object.keys(ABOUT_SELF_TOPICS)];
    expect(words.filter((word) => asToken(word) !== word)).toEqual([]);
  });

  it.each([
    // the three questions that failed in the browser
    ['who is poseidon', 'god_poseidon'],
    ['tell me about your story', 'god_poseidon'],
    ['what is the name of your father', 'god_kronos'],
    // who he is
    ['who are you?', 'god_poseidon'],
    ['hi, who are you', 'god_poseidon'],
    ['who r u', 'god_poseidon'],
    ['Poseidon', 'god_poseidon'],
    ['Tell me about Poseidon (Neptune)', 'god_poseidon'],
    ['tell me about yourself', 'god_poseidon'],
    ['what are you the god of?', 'god_poseidon'],
    ['where do you live?', 'god_poseidon'],
    ['how old are you?', 'god_poseidon'],
    ['do you cause earthquakes?', 'god_poseidon'],
    // his family
    ['who is your father?', 'god_kronos'],
    ['how were you born?', 'god_kronos'],
    ['who is your mother?', 'god_rhea'],
    ['who is your grandmother?', 'god_gaia'],
    ['who are your brothers?', 'god_zeus'],
    ['who is your brother Hades?', 'god_hades'],
    ['tell me about your sisters', 'god_hera'],
    ['who is your wife?', 'god_amphitrite'],
    ["Neptune's wife", 'god_amphitrite'],
    ['do you have children?', 'creature_triton'],
    ['tell me about your son Polyphemus', 'creature_polyphemus'],
    // his trident, horses and creatures
    ['where did you get your trident?', 'creature_elder_cyclopes'],
    ['did you make the horse?', 'creature_first_horse'],
    ['what is your favourite animal?', 'creature_delphin'],
    ['Tell me about Delphin, the Dolphin of Poseidon', 'creature_delphin'],
    ['what monsters do you command?', 'creature_trojan_cetus'],
    // his enemies
    ['who are your enemies?', 'creature_polyphemus'],
    ['why do you hate Odysseus?', 'creature_polyphemus'],
    ['why did you lose Athens to Athena?', 'god_athena'],
    // his realm and mortals
    ['why are you angry?', 'the_changing_sea_overview'],
    ['what do you think of humans?', 'the_changing_sea_overview'],
    // anything else he is asked about goes to search
    ['what do you think of coral?', 'cl_2025_001_biggest_coral_bleaching'],
    ['do you know about the Titanic?', 'rms_titanic_solas_1912'],
  ])('answers %j with %s', (text, id) => {
    const reply = converse([text]).replies[0];

    expect(reply?.step).toBe('aboutPoseidon');
    expect(reply?.entry?.id).toBe(id);
  });

  it('tells his story in order when asked about him again, then reminds', () => {
    const asks = ABOUT_SELF_STORY.map(() => 'tell me more about yourself');
    const { replies } = converse(['who are you?', ...asks]);

    expect(replies.slice(0, -1).map((reply) => reply?.entry?.id)).toEqual(ABOUT_SELF_STORY);
    expect(replies.at(-1)?.step).toBe('reminder');
  });

  it('goes on with his story on "tell me more" once an entry has no follow-ups left', () => {
    const { replies } = converse(['who are you?', 'tell me more']);

    expect(replies[1]?.step).toBe('aboutPoseidon');
    expect(replies[1]?.entry?.id).toBe(ABOUT_SELF_STORY[1]);
  });

  it('tells the next family member when asked again', () => {
    const { replies } = converse(['who are your brothers?', 'and your other brother?']);

    expect(replies.map((reply) => reply?.entry?.id)).toEqual(['god_zeus', 'god_hades']);
  });

  it('keeps thanks and apologies to Poseidon as small talk', () => {
    expect(converse(['thanks, Poseidon']).replies[0]?.step).toBe('smallTalk');
    expect(converse(['I meant no offence, great Poseidon']).replies[0]?.step).toBe('smallTalk');
  });

  it('leaves questions that are not about him to search', () => {
    const reply = converse(['tell me about Medusa']).replies[0];

    expect(reply?.step).toBe('search');
    expect(reply?.entry?.id).toBe('creature_medusa');
  });
});

describe('respond is pure', () => {
  it('never changes the state it is given', () => {
    const start = newSessionState();
    const before = structuredClone(start);
    converse(['hi', 'what about coral?', 'why?', 'another one'], start);

    expect(start).toEqual(before);
  });

  it('gives the same reply for the same state and message', () => {
    const state = converse(['what about coral?']).state;

    expect(respond(index, state, 'another one')).toEqual(respond(index, state, 'another one'));
  });
});
