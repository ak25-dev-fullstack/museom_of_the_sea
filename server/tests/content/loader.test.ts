/**
 * Tests for the content loader: the real content loads, and every kind of broken content throws
 * a ContentError naming the file and the field.
 */
import { mkdtempSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ContentError,
  DEFAULT_CONTENT_DIR,
  formatPath,
  loadContent,
  readRawContent,
  validateContent,
  type ContentFileKey,
  type RawContent,
} from '../../src/content/loader.js';

/**
 * A fresh deep copy of the real content's JSON, for each test to break. Typed loosely on purpose:
 * the tests poke at arbitrary fields to make the content invalid.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- deliberately untyped test JSON
function rawCopy(): Record<ContentFileKey, any> {
  return structuredClone(readRawContent());
}

/** Validates and returns the ContentError message (fails the test if nothing was thrown). */
function errorOf(raw: RawContent): string {
  try {
    validateContent(raw);
  } catch (error) {
    expect(error).toBeInstanceOf(ContentError);
    return (error as Error).message;
  }
  throw new Error('expected validateContent to throw');
}

describe('loadContent with the real files', () => {
  const content = loadContent();

  it('loads all events, nodes, exhibits and questions', () => {
    expect(content.events).toHaveLength(366);
    expect(content.nodes).toHaveLength(17);
    expect(content.exhibits).toHaveLength(5);
    expect(content.quiz).toHaveLength(15);
    expect(content.guide.id).toBe('poseidon');
  });

  it('builds lookup maps', () => {
    expect(content.eventsById.get('CL-2020-058')?.event).toBe(
      'Record-breaking 2020 Atlantic hurricane season',
    );
    expect(content.nodesById.get('cs.storms-floods.1')?.eventId).toBe('CL-2020-058');
  });
});

describe('validateContent names the file and field of each problem', () => {
  it('a wrong quiz answer letter', () => {
    const raw = rawCopy();
    raw.quiz.questions[4].correct = 'd';
    expect(errorOf(raw)).toMatch(/quiz\.json → questions\[4\]\.correct: /);
  });

  it('an unknown key (strict objects)', () => {
    const raw = rawCopy();
    raw.guide.nickname = 'Earth-shaker';
    expect(errorOf(raw)).toMatch(/guide\.json: .*nickname/);
  });

  it('a node pointing at an event that does not exist', () => {
    const raw = rawCopy();
    raw.nodes.nodes[2].eventId = 'CL-2099-001';
    expect(errorOf(raw)).toMatch(/nodes\.json → nodes\[2\]\.eventId: no event with id CL-2099-001/);
  });

  it('a retelling for an event that does not exist (D29)', () => {
    const raw = rawCopy();
    raw.retellings.retellings['CL-2099-001'] = { whatHappened: 'Nothing happened.' };
    expect(errorOf(raw)).toMatch(
      /retellings\.json → retellings\.CL-2099-001: no event with id CL-2099-001/,
    );
  });

  it('a retold layer the event does not have (D29)', () => {
    const raw = rawCopy();
    // CL-2023-027 has no Human impact in the data.
    raw.retellings.retellings['CL-2023-027'].humanImpact = 'Many were hurt.';
    expect(errorOf(raw)).toMatch(
      /retellings\.json → retellings\.CL-2023-027\.humanImpact: the event has no humanImpact/,
    );
  });

  it('a layer the event has but the retelling leaves out (D29)', () => {
    const raw = rawCopy();
    delete raw.retellings.retellings['CL-2020-058'].climateLink;
    expect(errorOf(raw)).toMatch(
      /retellings\.json → retellings\.CL-2020-058\.climateLink: missing/,
    );
  });

  it('a node whose speaker is not the guide', () => {
    const raw = rawCopy();
    raw.nodes.nodes[0].speaker = 'zeus';
    expect(errorOf(raw)).toMatch(/nodes\.json → nodes\[0\]\.speaker: is "zeus"/);
  });

  it('an exhibit category that is not a real category', () => {
    const raw = rawCopy();
    raw.exhibits.exhibits[1].categories = ['Icebergs'];
    expect(errorOf(raw)).toMatch(/exhibits\.json → exhibits\[1\]\.categories\[0\]/);
  });

  it('an exhibit entry that is not cs.<exhibit>.<n>', () => {
    const raw = rawCopy();
    raw.exhibits.exhibits[0].entries[2] = 'cs.ice-poles.3';
    expect(errorOf(raw)).toMatch(/exhibits\.json → exhibits\[0\]\.entries\[2\]: must be/);
  });

  it('a missing quiz question', () => {
    const raw = rawCopy();
    raw.quiz.questions.pop();
    expect(errorOf(raw)).toMatch(/quiz\.json → questions: missing question q\.mortals\.3/);
  });

  it('a lexicon term that is not normalised', () => {
    const raw = rawCopy();
    raw.lexicon.repent.push('Sorry!');
    expect(errorOf(raw)).toMatch(/lexicon\.json → repent\[\d+\]: must be stored normalised/);
  });

  it('a template placeholder the line may not use', () => {
    const raw = rawCopy();
    raw.templates.replies.rude[0] = 'Careful, {guideName}.';
    expect(errorOf(raw)).toMatch(
      /templates\.json → replies\.rude\[0\]: placeholder \{guideName\} is not allowed/,
    );
  });

  it('a category with no answer openers', () => {
    const raw = rawCopy();
    delete raw.templates.openers.Wildfire;
    expect(errorOf(raw)).toMatch(/templates\.json → openers\.Wildfire/);
  });

  it('an events file whose count is wrong', () => {
    const raw = rawCopy();
    raw.events.count = 365;
    expect(errorOf(raw)).toMatch(/events\.generated\.json → count: count does not match/);
  });

  it('several problems at once, all listed', () => {
    const raw = rawCopy();
    raw.quiz.questions[0].correct = 'x';
    raw.guide.id = 'Not A Slug';
    expect(errorOf(raw)).toMatch(/\(2 problems\)/);
  });
});

describe('readRawContent', () => {
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });

  it('reports a missing file and a file that is not valid JSON', () => {
    dir = mkdtempSync(join(tmpdir(), 'cs-content-'));
    cpSync(DEFAULT_CONTENT_DIR, dir, { recursive: true });
    rmSync(join(dir, 'guide.json'));
    writeFileSync(join(dir, 'quiz.json'), '{ not json');
    expect(() => readRawContent(dir)).toThrow(/guide\.json: could not be read/);
    expect(() => readRawContent(dir)).toThrow(/quiz\.json: is not valid JSON/);
  });
});

describe('formatPath', () => {
  it('writes array indexes in brackets', () => {
    expect(formatPath(['questions', 4, 'options', 'a'])).toBe('questions[4].options.a');
    expect(formatPath([])).toBe('');
  });
});
