import type { Fact, TurnResponse } from '@museum/shared';

export type ChatMode = 'learning' | 'immersion';

export type Sender = 'user' | 'poseiden' | 'system';

export type PatienceLevel = 0 | 1 | 2 | 3;

export type MoodLevel = 'calm' | 'agitated' | 'furious' | 'refusal';

export type TributeLevel = 'minor' | 'medium' | 'grand';

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: string;
  modeAtCreation: ChatMode;
  citation?: string;
  isTributeAcceptance?: boolean;
  isEasterEgg?: boolean;
  /** Guide replies only: `history` when facts are shown, `myth` for the intro (from the API). */
  factKind?: 'history' | 'myth' | null;
  /** Guide replies only: e.g. `AI, unverified` on an AI fallback answer. */
  label?: string | null;
  /** Guide replies only: the events this reply is based on, with their sources. */
  facts?: Fact[];
  /** Guide replies only: the matching events of a count or list question. */
  list?: TurnResponse['list'];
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
