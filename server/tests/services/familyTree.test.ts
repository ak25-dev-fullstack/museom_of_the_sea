import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadAllContent } from '../../src/content/loadContent.js';
import { familyTreeFor, RELATIVE_ENTRIES } from '../../src/services/familyTree.js';

// More questions than one visitor may send in a minute.
const app = createApp({ chatLimitPerMinute: 1000 });

/** The reply to one question from a new visitor. */
async function replyTo(text: string, mode = 'immersion') {
  const { body } = await request(app).post('/api/chat').send({ text, mode });
  return body.reply;
}

describe('POST /api/chat: the family tree', () => {
  it.each([
    'Tell me about your family',
    'Show me your family tree',
    'family tree',
    'Can I see the family tree, please?',
    "Who is in Poseidon's family?",
    'Who are your relatives?',
    'Who are your parents?',
    'How many brothers do you have?',
    'Who are your children?',
    'Hi, tell me about your family',
  ])('"%s" is answered, with the whole tree', async (text) => {
    const reply = await replyTo(text);
    expect(reply.kind).toBe('answer');
    expect(reply.familyTree).toBe('everyone');
  });

  it.each([
    ['Who is Athena?', 'athena'],
    ['Who is your father?', 'kronos'],
    ['Are you married?', 'amphitrite'],
    ['Who is your brother Hades?', 'hades'],
    ['How are you related to Zeus?', 'zeus'],
    ['Tell me about Medusa', 'medusa'],
    ['Is Theseus your son?', 'theseus'],
  ])('"%s" opens the tree on %s', async (text, focus) => {
    expect((await replyTo(text)).familyTree).toBe(focus);
    expect((await replyTo(text, 'learning')).familyTree).toBe(focus);
  });

  it.each([
    'Who are you?',
    'What happened to the Titanic?',
    'Tell me about Scylla',
    'What family of whales is the orca in?',
    'Hello',
    'What can I ask?',
    'You are stupid',
  ])('"%s" gets no tree (guard)', async (text) => {
    expect(await replyTo(text)).not.toHaveProperty('familyTree');
  });

  it("never comes with a care reply, even about the visitor's family (guard)", async () => {
    const reply = await replyTo('My family drowned');
    expect(reply.kind).toBe('care');
    expect(reply).not.toHaveProperty('familyTree');
  });

  it('still plays his recording', async () => {
    expect((await replyTo('Show me your family tree')).voice.src).toMatch(/\.mp3$/);
  });
});

describe('familyTreeFor', () => {
  it("leaves the visitor's own family alone (guard)", () => {
    expect(familyTreeFor('Would you like my family?', 'notFound', null)).toBeNull();
  });

  it.each(['care', 'insult', 'locked', 'smallTalk', 'help'] as const)(
    'gives none with a reply of kind %s',
    (kind) => expect(familyTreeFor('Tell me about your family', kind, null)).toBeNull(),
  );

  it('only names real entries', () => {
    const entries = loadAllContent().entries.map(({ id }) => id);
    expect(entries).toEqual(expect.arrayContaining(Object.keys(RELATIVE_ENTRIES)));
  });
});
