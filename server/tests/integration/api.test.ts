import { describe, it, expect } from 'vitest';
import request from 'supertest';
import type { ChatResponse, HealthResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';

const app = createApp();

/** Sends one chat message and returns the typed reply. */
async function ask(text: string, mode: 'learning' | 'immersion') {
  const res = await request(app).post('/api/chat').send({ text, mode });
  expect(res.status).toBe(200);
  return (res.body as ChatResponse).reply;
}

describe('Museum of the Sea API (whole app, real content)', () => {
  it('GET /api/health still works', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect((res.body as HealthResponse).status).toBe('ok');
  });

  // One question per topic in the-changing-sea.json, with the entry we expect.
  const questions: [string, string][] = [
    ['What is the temple at Cape Sounion?', 'ancient_mediterranean_baseline'], // Ancient Sea
    ['What happened to the Titanic?', 'rms_titanic_solas_1912'], // Catastrophic Sea Events
    ['How deep is the Mariana Trench?', 'trieste_mariana_trench_1960'], // Deep-Sea Exploration
    ['What is the Great Pacific Garbage Patch?', 'great_pacific_garbage_patch'], // Marine Pollution & Disasters
    ['Why did the Atlantic cod collapse?', 'atlantic_cod_collapse_1992'], // Overfishing & Ecosystem Shifts
    ['What is coral bleaching?', 'global_coral_bleaching_events'], // Climate & Warming Ocean
    ['What is the high seas treaty?', 'un_high_seas_treaty_bbnj'], // Ocean Governance & Recovery
  ];

  // One question per topic in gods.json and mythological-creatures.json.
  // Before B-10 these all got the "not found" line, because only
  // the-changing-sea.json was loaded.
  questions.push(
    ['Who is Kronos?', 'god_kronos'], // Titans & Primordials
    ['Who is Triton?', 'god_triton'], // Sea Deities
    ['Tell me about Heracles', 'god_heracles'], // Minor Deities & Heroes
    ['Tell me about Zeus', 'god_zeus'], // Olympian Gods
    ['Tell me about the Cyclops', 'creature_polyphemus'], // Giants & Cyclopes
    ['Tell me about Pegasus', 'creature_pegasus'], // Divine Steeds & Animals
    ['Who is Scylla?', 'creature_scylla'], // Sea Monsters
    ['What is the Minotaur?', 'creature_minotaur'], // Mythic Hybrids & Monsters
    ['Tell me about the sirens', 'creature_sirens'], // Sea Beings & Spirits
  );

  for (const [question, expectedId] of questions) {
    it(`learning: "${question}" -> ${expectedId}`, async () => {
      const reply = await ask(question, 'learning');
      expect(reply.matched).toBe(true);
      expect(reply.citation?.entryId).toBe(expectedId);
    });
  }

  it('gives the same entry in both modes, but different text', async () => {
    const learning = await ask('Tell me about dolphins', 'learning');
    const immersion = await ask('Tell me about dolphins', 'immersion');
    expect(immersion.matched).toBe(true);
    expect(immersion.text).not.toBe(learning.text);
    expect(immersion.citation).toBeNull();
  });

  it('falls back politely for off-topic questions in both modes', async () => {
    expect((await ask('How do I bake a cake?', 'learning')).matched).toBe(false);
    expect((await ask('How do I bake a cake?', 'immersion')).matched).toBe(false);
  });

  it('returns a JSON 400 for a malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/chat')
      .set('Content-Type', 'application/json')
      .send('{ "text": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns a JSON 404 for GET /api/chat (only POST exists)', async () => {
    const res = await request(app).get('/api/chat');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
