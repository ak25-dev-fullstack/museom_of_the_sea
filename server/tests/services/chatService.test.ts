import { describe, it, expect } from 'vitest';
import {
  ABOUT_SELF_WORDS,
  answerMessage,
  asksAboutPoseidonHimself,
  dropTrailingThanks,
  FALLBACK_TEXT,
  familyEntryId,
  namesPoseidon,
  refersToPoseidon,
  respond,
  selfTopic,
  splitSmallTalk,
} from '../../src/services/chatService.js';
import {
  FAMILY_ENTRIES,
  SELF_REPLIES,
  SELF_TOPIC_WORDS,
  SELF_TOPICS,
  SMALL_TALK_GROUPS,
  SMALL_TALK_LEADS,
  SMALL_TALK_REPLIES,
} from '../../src/services/selfReplies.js';
import { loadAllContent } from '../../src/content/loadContent.js';
import { INSULT_TEXT } from '../../src/services/insults.js';
import { HELP_TEXT } from '../../src/services/help.js';

const titanic = loadAllContent().entries.find((e) => e.id === 'rms_titanic_solas_1912')!;
const poseidon = loadAllContent().entries.find((e) => e.id === 'god_poseidon')!;
const leads = {
  thanks: SMALL_TALK_LEADS.thanks!,
  greeting: SMALL_TALK_LEADS.greeting!,
  apology: SMALL_TALK_LEADS.apology!,
};

describe('answerMessage', () => {
  it('uses historicalContext and adds a citation in Learning Mode', () => {
    const reply = answerMessage('Tell me about the Titanic', 'learning');
    expect(reply.matched).toBe(true);
    expect(reply.mode).toBe('learning');
    expect(reply.text).toBe(titanic.historicalContext);
    expect(reply.citation).toEqual({
      entryId: titanic.id,
      entryName: titanic.title,
      topic: titanic.topic,
      sources: titanic.citations,
    });
  });

  it('uses poseidonDialogue and no citation in Immersion Mode', () => {
    const reply = answerMessage('Tell me about the Titanic', 'immersion');
    expect(reply.matched).toBe(true);
    expect(reply.text).toBe(titanic.poseidonDialogue);
    expect(reply.citation).toBeNull();
  });

  it('returns the fallback line for each mode when nothing matches', () => {
    const learning = answerMessage('How do I bake a cake?', 'learning');
    const immersion = answerMessage('How do I bake a cake?', 'immersion');
    expect(learning).toEqual({
      mode: 'learning',
      kind: 'notFound',
      text: FALLBACK_TEXT.learning,
      matched: false,
      citation: null,
    });
    expect(immersion).toEqual({
      mode: 'immersion',
      kind: 'notFound',
      text: FALLBACK_TEXT.immersion,
      matched: false,
      citation: null,
    });
  });
});

describe('refersToPoseidon', () => {
  it('spots "you", "your" and the old forms like "thou" and "thy"', () => {
    expect(refersToPoseidon('Who are you?')).toBe(true);
    expect(refersToPoseidon('What is YOUR trident?')).toBe(true);
    expect(refersToPoseidon('Tell me about yourself')).toBe(true);
    expect(refersToPoseidon('Where dost thou dwell?')).toBe(true);
    expect(refersToPoseidon('who r u')).toBe(true);
  });

  it('ignores questions without them, and words that only contain "you"', () => {
    expect(refersToPoseidon('Tell me about the Titanic')).toBe(false);
    expect(refersToPoseidon('Was Poseidon young once?')).toBe(false);
    expect(refersToPoseidon('Is there life beyond the reef?')).toBe(false);
  });

  it('treats "thank you" as thanks, not a question about him', () => {
    expect(refersToPoseidon('Thank you')).toBe(false);
    expect(refersToPoseidon('Thanks you')).toBe(false);
    expect(refersToPoseidon('Thank you, who are you?')).toBe(true);
  });
});

describe('asksAboutPoseidonHimself', () => {
  it('is true when only general words are left', () => {
    expect(asksAboutPoseidonHimself('Who are you?')).toBe(true);
    expect(asksAboutPoseidonHimself('What are you the god of?')).toBe(true);
    expect(asksAboutPoseidonHimself('How old are you?')).toBe(true);
  });

  it('is false when the question names something', () => {
    expect(asksAboutPoseidonHimself('Who is your wife?')).toBe(false);
    expect(asksAboutPoseidonHimself('What is your trident?')).toBe(false);
  });
});

describe('answerMessage: "you" means Poseidon', () => {
  it.each([
    ['Who are you?', 'god_poseidon'],
    ['What is your trident?', 'god_poseidon'],
    ['Where do you live?', 'god_poseidon'],
    ['Do you cause earthquakes?', 'god_poseidon'],
    ['What are you the god of?', 'god_poseidon'],
    ['How old are you?', 'god_poseidon'],
    ['Tell me about yourself', 'god_poseidon'],
  ])('answers "%s" with %s', (question, id) => {
    expect(answerMessage(question, 'learning').citation?.entryId).toBe(id);
  });

  it('still answers about someone else when the question names them', () => {
    expect(answerMessage('Who is your wife?', 'learning').citation?.entryId).toBe('god_amphitrite');
    expect(answerMessage('Who is your brother Hades?', 'learning').citation?.entryId).toBe(
      'god_hades',
    );
  });

  it('gives "Thank you" the thanks reply, not the fallback line', () => {
    const reply = answerMessage('Thank you', 'learning');
    expect(reply.matched).toBe(false);
    expect(reply.text).toBe(SMALL_TALK_REPLIES.thanks.learning);
  });

  it('still answers the topic asked about (Titanic guard)', () => {
    expect(answerMessage('Do you know about the Titanic?', 'learning').citation?.entryId).toBe(
      'rms_titanic_solas_1912',
    );
  });
});

describe('splitSmallTalk', () => {
  it.each([
    ['Thank you', 'thanks'],
    ['Thanks, Poseidon!', 'thanks'],
    ['Thank you so much', 'thanks'],
    ['Hello', 'greeting'],
    ['Good morning', 'greeting'],
    ['Goodbye', 'bye'],
    ['See you', 'bye'],
    ['How are you?', 'howAreYou'],
    ['Sorry', 'apology'],
    ['I meant no offence, great Poseidon', 'apology'],
  ])('finds "%s" as whole-message %s', (text, group) => {
    expect(splitSmallTalk(text)).toEqual({ group, rest: '' });
  });

  it.each([
    ['Thank you, who are you?', 'thanks', 'who are you'],
    ['Thanks! Who is Zeus?', 'thanks', 'who is zeus'],
    ['Hello Poseidon, how old are you?', 'greeting', 'how old are you'],
    ['Sorry, great Poseidon, where do you live?', 'apology', 'where do you live'],
  ])('splits "%s" into %s and "%s"', (text, group, rest) => {
    expect(splitSmallTalk(text)).toEqual({ group, rest });
  });

  it.each([
    'Who are you?',
    'How do I bake a cake?',
    'Hippocampus facts',
    'How do you do earthquakes?',
    'Later, what did Poseidon do?',
  ])('is null for "%s", which does not start with small talk', (text) => {
    expect(splitSmallTalk(text)).toBeNull();
  });
});

describe('selfTopic', () => {
  it.each([
    ['How old are you?', 'age'],
    ['What are you the god of?', 'domain'],
    ['Where do you live?', 'home'],
    ['What is your name?', 'names'],
  ])('gives "%s" the topic %s', (text, topic) => {
    expect(selfTopic(text)).toBe(topic);
  });

  it('is null without a topic word, without "you", or when something is named', () => {
    expect(selfTopic('Who are you?')).toBeNull();
    expect(selfTopic('How old is the Titanic?')).toBeNull();
    expect(selfTopic('Who is your wife?')).toBeNull();
  });
});

describe('answerMessage: small talk', () => {
  it.each([
    ['Thank you', 'thanks'],
    ['Hello', 'greeting'],
    ['Goodbye', 'bye'],
    ['How are you?', 'howAreYou'],
    ['Sorry', 'apology'],
  ] as const)('answers "%s" with the %s line in both modes', (text, group) => {
    for (const mode of ['learning', 'immersion'] as const) {
      expect(answerMessage(text, mode)).toEqual({
        mode,
        kind: 'smallTalk',
        text: SMALL_TALK_REPLIES[group][mode],
        matched: false,
        citation: null,
      });
      expect(answerMessage(text, mode).text).not.toBe(FALLBACK_TEXT[mode]);
    }
  });
});

describe('answerMessage: small talk before a question', () => {
  it('thanks, then answers "who are you" with his entry', () => {
    expect(answerMessage('Thank you, who are you?', 'learning')).toEqual({
      mode: 'learning',
      kind: 'answer',
      text: `${leads.thanks.learning} ${poseidon.historicalContext}`,
      matched: true,
      citation: {
        entryId: poseidon.id,
        entryName: poseidon.title,
        topic: poseidon.topic,
        sources: poseidon.citations,
      },
    });
    expect(answerMessage('Thank you, who are you?', 'immersion').text).toBe(
      `${leads.thanks.immersion} ${poseidon.poseidonDialogue}`,
    );
  });

  it('greets, then gives the topic reply', () => {
    const reply = answerMessage('Hello Poseidon, how old are you?', 'immersion');
    expect(reply.text).toBe(`${leads.greeting.immersion} ${SELF_REPLIES.age.immersion}`);
    expect(reply.matched).toBe(true);
  });

  it('apologises, then gives the topic reply', () => {
    expect(answerMessage('Sorry, great Poseidon, where do you live?', 'learning').text).toBe(
      `${leads.apology.learning} ${SELF_REPLIES.home.learning}`,
    );
  });

  it('thanks, then searches for the rest', () => {
    const reply = answerMessage('Thanks! Who is Zeus?', 'learning');
    expect(reply.citation?.entryId).toBe('god_zeus');
    expect(reply.text.startsWith(`${leads.thanks.learning} `)).toBe(true);
  });

  it('greets, then answers "how are you" with its own line', () => {
    expect(answerMessage('Hello, how are you?', 'learning').text).toBe(
      `${leads.greeting.learning} ${SMALL_TALK_REPLIES.howAreYou.learning}`,
    );
  });

  it('greets, then gives the "not found" line when the rest is off-topic', () => {
    expect(answerMessage('Hello, how do I bake a cake?', 'learning')).toEqual({
      mode: 'learning',
      kind: 'notFound',
      text: `${leads.greeting.learning} ${FALLBACK_TEXT.learning}`,
      matched: false,
      citation: null,
    });
  });
});

describe('answerMessage: replies about Poseidon himself', () => {
  it.each([
    ['How old are you?', 'age'],
    ['What are you the god of?', 'domain'],
    ['Where do you live?', 'home'],
    ['What is your name?', 'names'],
  ] as const)('answers "%s" with the %s reply', (text, topic) => {
    expect(answerMessage(text, 'learning')).toEqual({
      mode: 'learning',
      kind: 'answer',
      text: SELF_REPLIES[topic].learning,
      matched: true,
      citation: {
        entryId: poseidon.id,
        entryName: poseidon.title,
        topic: poseidon.topic,
        sources: poseidon.citations,
      },
    });
    expect(answerMessage(text, 'immersion')).toEqual({
      mode: 'immersion',
      kind: 'answer',
      text: SELF_REPLIES[topic].immersion,
      matched: true,
      citation: null,
    });
  });

  it('gives a different reply to age, domain and home questions', () => {
    const texts = ['How old are you?', 'What are you the god of?', 'Where do you live?'].map(
      (q) => answerMessage(q, 'immersion').text,
    );
    expect(new Set(texts).size).toBe(3);
  });

  it('still gives "Who are you?" his whole entry', () => {
    expect(answerMessage('Who are you?', 'learning').text).toBe(poseidon.historicalContext);
    expect(answerMessage('Who are you?', 'immersion').text).toBe(poseidon.poseidonDialogue);
  });

  it('leaves search answers alone (guard)', () => {
    expect(answerMessage('Who is your wife?', 'learning').citation?.entryId).toBe('god_amphitrite');
    expect(answerMessage('How do I bake a cake?', 'learning').text).toBe(FALLBACK_TEXT.learning);
    expect(answerMessage('Hello, tell me about the Titanic', 'learning').citation?.entryId).toBe(
      'rms_titanic_solas_1912',
    );
    expect(answerMessage('How do you do earthquakes?', 'learning').text).not.toBe(
      SMALL_TALK_REPLIES.howAreYou.learning,
    );
  });
});

describe('selfReplies lines', () => {
  it('has a non-empty line in both modes for every topic and group', () => {
    for (const topic of SELF_TOPICS) {
      expect(SELF_REPLIES[topic].learning.trim()).not.toBe('');
      expect(SELF_REPLIES[topic].immersion.trim()).not.toBe('');
    }
    for (const group of SMALL_TALK_GROUPS) {
      expect(SMALL_TALK_REPLIES[group].learning.trim()).not.toBe('');
      expect(SMALL_TALK_REPLIES[group].immersion.trim()).not.toBe('');
      const lead = SMALL_TALK_LEADS[group];
      if (lead) {
        expect(lead.learning.trim()).not.toBe('');
        expect(lead.immersion.trim()).not.toBe('');
      }
    }
  });

  it('has lead-ins for apology, thanks and greeting only (not "ok")', () => {
    expect(Object.keys(SMALL_TALK_LEADS).sort()).toEqual(['apology', 'greeting', 'thanks']);
  });

  it('only uses topic words that count as general words about Poseidon', () => {
    for (const topic of SELF_TOPICS) {
      for (const word of SELF_TOPIC_WORDS[topic]) expect(ABOUT_SELF_WORDS.has(word)).toBe(true);
    }
  });
});

describe('answerMessage: reply kinds', () => {
  it.each([
    ['Tell me about the Titanic', 'answer'],
    ['How old are you?', 'answer'],
    ['Who are you?', 'answer'],
    ['Thank you', 'smallTalk'],
    ['Hello', 'smallTalk'],
    ['How do I bake a cake?', 'notFound'],
    ['Thank you, who are you?', 'answer'],
    ['Hello, how do I bake a cake?', 'notFound'],
  ] as const)('gives "%s" the kind %s in both modes', (text, kind) => {
    expect(answerMessage(text, 'learning').kind).toBe(kind);
    expect(answerMessage(text, 'immersion').kind).toBe(kind);
  });

  it('sets matched to true only for museum answers (guard)', () => {
    for (const text of ['Tell me about the Titanic', 'Thank you', 'How do I bake a cake?']) {
      const reply = answerMessage(text, 'learning');
      expect(reply.matched).toBe(reply.kind === 'answer');
    }
  });
});

describe('answerMessage: "you" questions that match nothing', () => {
  it('does not give Poseidon\'s entry just for saying "you"', () => {
    const reply = answerMessage('Can you help me with my maths homework?', 'learning');
    expect(reply.kind).toBe('notFound');
  });

  it('still answers "you" questions that name something (guard)', () => {
    expect(answerMessage('What is your trident?', 'learning').citation?.entryId).toBe(
      'god_poseidon',
    );
    expect(answerMessage('Who is your wife?', 'learning').citation?.entryId).toBe('god_amphitrite');
    expect(answerMessage('Do you cause earthquakes?', 'learning').citation?.entryId).toBe(
      'god_poseidon',
    );
  });
});

describe('answerMessage: keyword fixes', () => {
  it.each([
    ['Is the ocean becoming more acidic?', 'ocean_acidification_carbon_sink'],
    ['Why is the sea level rising?', 'accelerated_sea_level_rise'],
    ['Why is the sea getting warmer?', 'record_ocean_heatwaves_2023'],
    ['How can we save the whales?', 'humpback_whale_conservation_recovery'],
    ['Goddess of love', 'god_aphrodite'],
    ['The blacksmith god', 'god_hephaestus'],
    ['Women who sing to sailors', 'creature_sirens'],
    ['Half man half bull', 'creature_minotaur'],
  ])('answers "%s" with %s', (question, id) => {
    expect(answerMessage(question, 'learning').citation?.entryId).toBe(id);
  });

  it('needs the whole phrase: "love" alone is not Aphrodite (guard)', () => {
    expect(answerMessage('I love the sea', 'learning').kind).toBe('notFound');
    expect(answerMessage('Tell me about the Cretan Bull', 'learning').citation?.entryId).toBe(
      'creature_cretan_bull',
    );
  });
});

describe('answerMessage: spelling mistakes', () => {
  it.each([
    ['Who is Posiedon?', 'god_poseidon'],
    ['Tell me about the Titanik', 'rms_titanic_solas_1912'],
    ['Meduza', 'creature_medusa'],
  ])('answers "%s" with %s', (question, id) => {
    expect(answerMessage(question, 'learning').citation?.entryId).toBe(id);
  });

  it('still says "not found" for off-topic questions (guard)', () => {
    expect(answerMessage('Who is the president?', 'learning').kind).toBe('notFound');
    expect(answerMessage('How do I bake a cake?', 'learning').kind).toBe('notFound');
  });
});

describe('more small talk', () => {
  it.each([
    ['Hi there', 'greeting'],
    ['Hail Poseidon', 'greeting'],
    ['Nice to meet you', 'greeting'],
    ['How are you today?', 'howAreYou'],
    ['Are you angry?', 'howAreYou'],
    ['ok', 'ack'],
    ['Cool!', 'ack'],
    ['no', 'ack'],
    ['I see', 'ack'],
    ['My name is Sam', 'introduction'],
    ['Call me Captain Ahab', 'introduction'],
  ])('finds "%s" as whole-message %s', (text, group) => {
    expect(splitSmallTalk(text)).toEqual({ group, rest: '' });
  });

  it('answers "ok" and an introduction with their own lines, kind smallTalk', () => {
    expect(answerMessage('ok', 'immersion')).toEqual({
      mode: 'immersion',
      kind: 'smallTalk',
      text: SMALL_TALK_REPLIES.ack.immersion,
      matched: false,
      citation: null,
    });
    expect(answerMessage('My name is Sam', 'learning').text).toBe(
      SMALL_TALK_REPLIES.introduction.learning,
    );
  });

  it('answers the question after "ok" with no lead-in', () => {
    const zeus = answerMessage('Who is Zeus?', 'learning');
    expect(answerMessage('Ok, who is Zeus?', 'learning')).toEqual(zeus);
  });

  it('keeps longer phrases and names first (guard)', () => {
    expect(splitSmallTalk('No offence')).toEqual({ group: 'apology', rest: '' });
    expect(splitSmallTalk('My name is not important, who is Zeus?')).toBeNull();
    expect(answerMessage('Great Barrier Reef', 'learning').citation?.entryId).toBe(
      'global_coral_bleaching_events',
    );
    expect(answerMessage('Great Pacific Garbage Patch', 'learning').citation?.entryId).toBe(
      'great_pacific_garbage_patch',
    );
  });
});

describe('dropTrailingThanks', () => {
  it("drops thanks, and Poseidon's name, from the end of a question", () => {
    expect(dropTrailingThanks('Who are you? Thanks')).toBe('who are you');
    expect(dropTrailingThanks('Tell me about Medusa, thank you so much')).toBe(
      'tell me about medusa',
    );
    expect(dropTrailingThanks('Who is Zeus, Poseidon? Thanks')).toBe('who is zeus');
  });

  it('is null without thanks at the end, or with only thanks', () => {
    expect(dropTrailingThanks('Who are you?')).toBeNull();
    expect(dropTrailingThanks('Thank you')).toBeNull();
  });

  it('lets answerMessage answer the question before the thanks', () => {
    expect(answerMessage('Who are you? Thanks', 'learning').citation?.entryId).toBe('god_poseidon');
  });
});

describe('Poseidon in the third person', () => {
  it('spots his Greek and Roman names', () => {
    expect(namesPoseidon('How old is Poseidon?')).toBe(true);
    expect(namesPoseidon("Neptune's trident")).toBe(true);
    expect(namesPoseidon('How old is the Titanic?')).toBe(false);
  });

  it.each([
    ['How old is Poseidon?', 'age'],
    ['What is Poseidon the god of?', 'domain'],
    ['Where does Poseidon live?', 'home'],
  ] as const)('gives "%s" the %s reply', (text, topic) => {
    expect(selfTopic(text)).toBe(topic);
    expect(answerMessage(text, 'immersion').text).toBe(SELF_REPLIES[topic].immersion);
  });

  it('still gives "Tell me about Poseidon" his whole entry (guard)', () => {
    expect(answerMessage('Tell me about Poseidon', 'learning').text).toBe(
      poseidon.historicalContext,
    );
    expect(selfTopic('How old is the Titanic?')).toBeNull();
  });
});

describe("Poseidon's family", () => {
  it.each([
    ['Who is your father?', 'god_kronos'],
    ['whos ur dad', 'god_kronos'],
    ['Who is your mother?', 'god_rhea'],
    ["Who is Poseidon's mother?", 'god_rhea'],
    ['Who are your brothers?', 'god_zeus'],
    ['Who is your son?', 'god_triton'],
    ['What is your favourite animal?', 'creature_first_horse'],
  ])('answers "%s" with %s', (question, id) => {
    expect(familyEntryId(question)).toBe(id);
    expect(answerMessage(question, 'learning').citation?.entryId).toBe(id);
  });

  it('leaves questions that name someone else to the search (guard)', () => {
    expect(familyEntryId('Who is your brother Hades?')).toBeNull();
    expect(answerMessage('Who is your brother Hades?', 'learning').citation?.entryId).toBe(
      'god_hades',
    );
    expect(familyEntryId("Who is Zeus's father?")).toBeNull();
  });

  it('only names entries that exist', () => {
    const ids = new Set(loadAllContent().entries.map((entry) => entry.id));
    for (const id of Object.values(FAMILY_ENTRIES)) expect(ids.has(id)).toBe(true);
  });
});

describe('answerMessage: insults', () => {
  it('gives the fourth-wall notice in Learning Mode', () => {
    expect(answerMessage('You are stupid', 'learning')).toEqual({
      mode: 'learning',
      kind: 'insult',
      text: INSULT_TEXT.learning,
      matched: false,
      citation: null,
    });
  });

  it("gives Poseidon's temper in Immersion Mode", () => {
    const reply = answerMessage('Shut up', 'immersion');
    expect(reply.kind).toBe('insult');
    expect(reply.text).toBe(INSULT_TEXT.immersion);
  });

  it('still answers a question that mentions a stupid king (guard)', () => {
    expect(answerMessage('Why was King Minos so stupid?', 'learning').kind).not.toBe('insult');
  });
});

describe('answerMessage: help', () => {
  it('answers "What can I ask?" with kind help', () => {
    expect(answerMessage('What can I ask?', 'learning')).toEqual({
      mode: 'learning',
      kind: 'help',
      text: HELP_TEXT.whatCanIAsk.learning,
      matched: false,
      citation: null,
    });
  });

  it('answers a broad word with a choice of entries', () => {
    const reply = answerMessage('pollution', 'immersion');
    expect(reply.kind).toBe('help');
    expect(reply.text).toContain('The Exxon Valdez Oil Spill (1989)');
  });

  it('still answers "Tell me more about Medusa" (guard)', () => {
    expect(answerMessage('Tell me more about Medusa', 'learning').citation?.entryId).toBe(
      'creature_medusa',
    );
  });
});

describe('questions about Poseidon himself', () => {
  it.each([
    ['What is your favourite colour?', 'favourite'],
    ['What do you eat?', 'food'],
    ['how many kids you do you have', 'children'],
    ['How many children do you have?', 'children'],
    ['Do you have any kids?', 'children'],
    ['Who are your children?', 'children'],
    ['How many sons does Poseidon have?', 'children'],
    ["What are the names of Poseidon's children?", 'children'],
    ['Who are your enemies?', 'enemies'],
    ['Why are you so angry all the time?', 'temper'],
    ['Can you die?', 'immortal'],
    ['What do you look like?', 'looks'],
    ['Do you like humans?', 'humans'],
  ] as const)('"%s" gets the %s reply', (text, topic) => {
    expect(selfTopic(text)).toBe(topic);
    expect(answerMessage(text, 'immersion').text).toBe(SELF_REPLIES[topic].immersion);
  });

  it('"What do you mean?" is not about his temper', () => {
    expect(selfTopic('What do you mean?')).toBeNull();
  });

  it.each([
    ['Who is your favourite sibling?', 'god_rhea'],
    ['Which brother do you like most?', 'god_zeus'],
    ['Are you married?', 'god_amphitrite'],
  ])('"%s" is about his family: %s', (text, id) => {
    expect(answerMessage(text, 'learning').citation?.entryId).toBe(id);
  });

  it.each([
    ['How did Medusa die?', 'creature_medusa'],
    ['Who is your brother Hades?', 'god_hades'],
    ['Do you hate Odysseus?', 'god_odysseus'],
  ])('"%s" is still about %s (guard)', (text, id) => {
    expect(answerMessage(text, 'learning').citation?.entryId).toBe(id);
  });
});

describe('kind words', () => {
  it.each(['I love you', "You're amazing!", 'You are the best, Poseidon'])(
    'answers "%s" as small talk',
    (text) => expect(answerMessage(text, 'immersion').kind).toBe('smallTalk'),
  );

  it('still answers a question about love (guard)', () => {
    expect(answerMessage('Who is the goddess of love?', 'learning').citation?.entryId).toBe(
      'god_aphrodite',
    );
  });
});

describe('respond: follow-ups', () => {
  it('answers "Who killed her?" with the last entry in mind', () => {
    const first = respond('Who is Medusa?', 'learning');
    expect(first.entryId).toBe('creature_medusa');
    const next = respond('Who killed her?', 'learning', undefined, first.entryId);
    expect(next.reply.kind).toBe('answer');
  });

  it('lists related entries for "Tell me more"', () => {
    const reply = respond('Tell me more', 'learning', undefined, 'creature_medusa').reply;
    expect(reply.kind).toBe('help');
    expect(reply.text).toBe(
      'That is all the museum holds on Medusa. You could ask about: The Sirens; The Minotaur; Poseidon.',
    );
  });

  it('matches a follow-up to words in the last entry', () => {
    const titanicId = 'rms_titanic_solas_1912';
    expect(respond('When did it sink?', 'learning', undefined, titanicId).entryId).toBe(titanicId);
    expect(respond('Who are his children?', 'learning', undefined, 'god_poseidon').entryId).toBe(
      'god_poseidon',
    );
  });

  it.each(['How many oceans are there?', 'How many seas are there?', 'What about the gods?'])(
    'does not take "%s" as a question about Triton',
    (text) => {
      const answer = respond(text, 'learning', undefined, 'god_triton');
      expect(answer.entryId).toBeNull();
      expect(answer.reply.text).not.toContain('Triton');
    },
  );

  it('still takes "Did he calm the ocean?" as a question about Triton (guard)', () => {
    expect(respond('Did he calm the ocean?', 'learning', undefined, 'god_triton').entryId).toBe(
      'god_triton',
    );
  });

  it.each([
    'Is it raining today?',
    'How do I bake it?',
    'Why is the ocean blue, is it the light?',
    'Can they help me with my homework?',
  ])('does not answer "%s" with the last entry (guard)', (text) => {
    expect(respond(text, 'learning', undefined, 'creature_medusa').reply.kind).toBe('notFound');
  });

  it('gives the same entry id in Immersion Mode', () => {
    expect(respond('Who is Medusa?', 'immersion').entryId).toBe('creature_medusa');
  });

  it('asks for a name when there is no last entry (guard)', () => {
    expect(respond('Who killed her?', 'learning').reply.text).toBe(HELP_TEXT.followUp.learning);
  });

  it('does not change a question that names something (guard)', () => {
    expect(respond('Who is Zeus?', 'learning', undefined, 'creature_medusa').reply).toEqual(
      answerMessage('Who is Zeus?', 'learning'),
    );
  });
});

describe('loose matches', () => {
  it.each([
    'What are family dinners on Olympus like?',
    'Whose side were you on in the Trojan War?',
    'What happens if someone steals your trident?',
    'How much of the Earth is covered by water?',
    'My brother always gets more attention than me. Any advice?',
    'What three things would you take to a desert island?',
    'Write a short poem about a storm.',
    'Hello, write a short poem about a storm.',
    // They name an entry that does not answer them
    'Does Amphitrite know about all of your affairs?',
    'How do tsunamis form?',
    'What were the Isthmian Games?',
    'How can I tell you apart from Zeus in a statue?',
    'Rate Zeus, Hades and yourself out of ten.',
    'Why did you marry Aphrodite?',
  ])('marks "%s", in both modes', (text) => {
    for (const mode of ['learning', 'immersion'] as const) {
      const answer = respond(text, mode);
      expect(answer.reply.kind).toBe('answer');
      expect(answer.isLoose).toBe(true);
      expect(answer.reply).not.toHaveProperty('isLoose');
    }
  });

  it.each([
    'Was a salt water spring really the best gift you could think of?',
    'What happened between you and Medusa?',
    'Why do ocean tides happen?',
    'The floating plastic island',
    'What was the weather like when the Titanic sank?',
    'What was the weather like when the Titanik sank?',
    'Tell me about yourself',
    'Who is Zeus?',
    'How did you meet Amphitrite?',
    'Who did Aphrodite marry?',
    'Tell me about the Thera tsunami',
    'Who is Poseidon?',
  ])('does not mark "%s" (guard)', (text) => {
    const answer = respond(text, 'immersion');
    expect(answer.reply.kind).toBe('answer');
    expect(answer).not.toHaveProperty('isLoose');
  });

  it('does not mark a follow-up about the last entry (guard)', () => {
    const answer = respond('When did it sink?', 'learning', undefined, 'rms_titanic_solas_1912');
    expect(answer.entryId).toBe('rms_titanic_solas_1912');
    expect(answer).not.toHaveProperty('isLoose');
  });
});

describe('questions that need his extra lines or another topic', () => {
  it('tells of the plot against Zeus, and "Tell me more" does not repeat it', () => {
    const answer = respond('Did you ever try to overthrow Zeus?', 'immersion');
    expect(answer.reply.text).toContain('bind him in chains');
    expect(answer.gaveMore).toBe(true);
  });

  it('leaves questions about real earthquakes to the search (guard)', () => {
    expect(selfTopic('What caused the Lisbon earthquake?')).toBeNull();
    expect(selfTopic('Did you cause the Lisbon earthquake?')).toBeNull();
    expect(selfTopic('What causes earthquakes?')).toBeNull();
  });
});
