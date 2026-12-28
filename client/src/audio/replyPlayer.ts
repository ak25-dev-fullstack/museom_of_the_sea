/**
 * @module audio/replyPlayer
 *
 * The one audio element that plays Poseidon's replies. Phones only let a page
 * play sound by itself through an element the visitor has started with a tap,
 * so every reply uses the same one. It also means two replies never overlap.
 */
let player: HTMLAudioElement | undefined;

/** The player, made the first time it is needed. */
export function getReplyPlayer(): HTMLAudioElement {
  player ??= new Audio();
  return player;
}

/** Call this from a click or tap, so that later replies may play by themselves. Loads no file. */
export function unlockReplyPlayer(): void {
  getReplyPlayer().load();
}
