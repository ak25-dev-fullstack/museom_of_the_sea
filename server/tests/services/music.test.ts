import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { answerMessage } from '../../src/services/chatService.js';
import { FAVOURITE_SONG, FAVOURITE_SONG_TEXT, asksAboutMusic } from '../../src/services/music.js';

describe('asksAboutMusic', () => {
  it.each([
    'What is your favourite song?',
    "what's ur fav song",
    'What music do you like?',
    'Do you like music?',
    'What kind of music do you listen to?',
    'What do you listen to?',
    'Who is your favorite singer?',
    'Play me a song',
    'Can you play some music, Poseidon?',
    'Do you know Billie Eilish?',
  ])('is true for "%s"', (text) => {
    expect(asksAboutMusic(text)).toBe(true);
  });

  it.each([
    'What song did the Sirens sing?',
    'What was their song?',
    'Tell me about whale song',
    'Who is the god of music?',
    'What is your favourite animal?',
    'Listen to me',
    'What colour are your eyes?',
  ])('is false for "%s"', (text) => {
    expect(asksAboutMusic(text)).toBe(false);
  });
});

describe('his favourite song', () => {
  it('comes with the reply in Immersion Mode, also after a greeting', () => {
    const reply = { kind: 'smallTalk', text: FAVOURITE_SONG_TEXT, song: FAVOURITE_SONG };
    expect(answerMessage('What is your favourite song?', 'immersion')).toMatchObject(reply);
    const greeted = answerMessage('Hello, what music do you like?', 'immersion');
    expect(greeted.song).toEqual(FAVOURITE_SONG);
  });

  it('is not in Learning Mode', () => {
    expect(answerMessage('What is your favourite song?', 'learning').song).toBeUndefined();
  });

  it('is sent by the API, with his recording, and never pays for a voice or asks Claude', async () => {
    const speak = vi.fn();
    const askClaude = vi.fn();
    const res = await request(createApp({ speak, askClaude }))
      .post('/api/chat')
      .send({ text: 'What music do you like?', mode: 'immersion', voice: true });
    expect(res.body.reply).toMatchObject({ text: FAVOURITE_SONG_TEXT, song: FAVOURITE_SONG });
    expect(res.body.reply.voice.src).toContain('/favourite-song.mp3');
    expect(speak).not.toHaveBeenCalled();
    expect(askClaude).not.toHaveBeenCalled();
    expect(res.headers['content-security-policy']).toContain('https://www.youtube-nocookie.com');
  });
});
