/**
 * @module components/ReplyRecording
 *
 * Plays the recording of a reply whose text is already showing in full. Draws nothing.
 */
import type { ReplyVoice } from '@museum/shared';
import { useSpokenWords } from '../hooks/useSpokenWords';

export default function ReplyRecording({ voice }: { voice: ReplyVoice }) {
  useSpokenWords(voice);
  return null;
}
