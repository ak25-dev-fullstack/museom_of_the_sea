/**
 * @module components/ReplyRecording
 *
 * Plays the recording of a reply whose text is already showing in full. Draws nothing.
 * It is used for care replies, so it does not report that he is speaking: a visitor who needs help
 * can always write at once.
 */
import type { ReplyVoice } from '@museum/shared';
import { useSpokenWords } from '../hooks/useSpokenWords';

export default function ReplyRecording({ voice }: { voice: ReplyVoice }) {
  useSpokenWords(voice);
  return null;
}
