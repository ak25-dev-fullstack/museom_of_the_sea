/**
 * @module services/music
 *
 * Easter egg: asked about music in Immersion Mode, Poseidon names his favourite
 * song and the page plays it. Learning Mode has facts only, so it does not know it.
 *
 * The song is not in this repository. The page plays the artist's official video
 * from YouTube, so there is no copy to license.
 */
import type { ReplySong } from '@museum/shared';
import { tokenise } from '../engine/tokenise.js';

export const FAVOURITE_SONG: ReplySong = {
  title: 'Ocean Eyes',
  artist: 'Billie Eilish',
  youtubeId: 'viimfQi_pUw',
};

/** What he says before it plays. Recorded as `favourite-song`, so record it again if it changes. */
export const FAVOURITE_SONG_TEXT =
  'Ocean Eyes, Billie Eilish. I assumed it was about me. Nobody has dared correct me.';

/** Words that make a question about music, as `tokenise` leaves them. */
const MUSIC_WORDS: ReadonlySet<string> = new Set([
  'music', 'song', 'songs', 'singer', 'singers', 'band', 'bands', 'musician', 'musicians',
  'playlist', 'tune', 'tunes',
]); // prettier-ignore

/** Words that may stand next to them: "What KIND of music do you LIKE?". */
const MUSIC_FILLER: ReadonlySet<string> = new Set([
  'favourite', 'favorite', 'fav', 'fave', 'favourites', 'favorites', 'best', 'top', 'most',
  'like', 'love', 'enjoy', 'prefer', 'hear', 'listen', 'listening', 'play', 'sing', 'put', 'know',
  'recommend', 'got', 'any', 'some', 'one', 'good', 'kind', 'kinds', 'type', 'types', 'sort',
  'genre', 'style', 'taste', 'pop', 'whats', 'whos', 'which', 'ur', 'us', 'so', 'really', 'ever',
  'into', 'think', 'if', 'poseidon', 'neptune', 'mortal', 'human', 'today', 'now', 'right', 'again',
]); // prettier-ignore

/** Words that point at someone else: "What was their song?" after the Sirens. */
const SOMEONE_ELSE = /\b(he|him|his|she|her|hers|they|them|their|theirs)\b/i;

/** Questions about music without a music word, or that name the song itself. */
const MUSIC_PHRASES =
  /\bbillie eilish\b|\bocean eyes\b|\bwhat (do|are) (you|u) (like to |usually )?listen(ing)? to\b/i;

/**
 * Whether the visitor asks about music in general or his taste in it. Every other
 * word must be filler, so "Tell me about whale song", "What song did the Sirens
 * sing?" and "Who is the god of music?" are left to the museum entries.
 */
export function asksAboutMusic(text: string): boolean {
  if (MUSIC_PHRASES.test(text)) return true;
  if (SOMEONE_ELSE.test(text)) return false;
  const words = tokenise(text);
  return (
    words.some((word) => MUSIC_WORDS.has(word)) &&
    words.every((word) => MUSIC_WORDS.has(word) || MUSIC_FILLER.has(word))
  );
}
