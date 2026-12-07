import type { ChatCitation, LoreKind } from '@museum/shared';

export type ChatMode = 'learning' | 'immersion';

export type Sender = 'user' | 'poseidon' | 'system';

export type PatienceLevel = 0 | 1 | 2 | 3;

export type MoodLevel = 'calm' | 'agitated' | 'furious' | 'refusal';

export type TributeLevel = 'minor' | 'medium' | 'grand';

/**
 * One message in the feed: the visitor's, or Poseidon's as `/api/chat` and `/api/reset` send it
 * (`ChatMessage` in `@museum/shared`, which is assignable to this type).
 */
export interface ChatMessage {
  id: string;
  sender: Sender;
  text: string;
  /** Milliseconds since the Unix epoch. */
  timestamp: number;
  /** The mode the message was sent in. */
  mode: ChatMode;
  /** Myth or history, on every reply that tells lore. */
  kind?: LoreKind;
  /** Sources, in learning mode only. */
  citations?: ChatCitation[];
  /** True when the reply steps outside the story. */
  isFourthWall?: boolean;
  isTributeAcceptance?: boolean;
  isEasterEgg?: boolean;
}

export interface TributeOffering {
  id: string;
  label: string;
  tier: TributeLevel;
  patienceRestore: 1 | 3 | 5;
  isCursed?: boolean;
}

export interface IconProps {
  size?: number;
  className?: string;
}
