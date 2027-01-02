import type {
  FamilyTreeFocus,
  ReplyAnimation,
  ReplyKind,
  ReplySong,
  ReplyVoice,
} from '@museum/shared';

export type ChatMode = 'learning' | 'immersion';

export type Sender = 'user' | 'poseidon' | 'system';

export type PatienceLevel = 0 | 1 | 2 | 3;

export type MoodLevel = 'calm' | 'agitated' | 'furious' | 'refusal';

export type TributeLevel = 'minor' | 'medium' | 'grand';

export interface ChatCitation {
  id: string;
  title: string;
  /** The entry's exhibit topic, e.g. `Deep-Sea Exploration`. Not a quote from the source. */
  topic: string;
  source: string;
}

export interface ChatMessage {
  id: string;
  sender: Sender | string;
  text: string;
  timestamp: number | string;
  mode?: ChatMode;
  modeAtCreation?: ChatMode;
  citations?: ChatCitation[];
  citation?: string;
  /** What kind of reply the server sent. Missing on visitor messages and on lines the client writes. */
  kind?: ReplyKind;
  /** The server's id for the question and this reply. Sent back when they are deleted. */
  exchangeId?: string;
  isTributeAcceptance?: boolean;
  isEasterEgg?: boolean;
  /** True when Poseidon breaks character in Learning Mode; shows the "Switch to Immersion Mode" button. */
  isFourthWall?: boolean;
  /** True for replies that appear word by word. Care replies, errors and the greeting do not. */
  isSpoken?: boolean;
  /** True on an error line when asking the same question again may work. */
  canRetry?: boolean;
  /** The recording of this reply, if there is one. Only played while the voice is on. */
  voice?: ReplyVoice;
  /** Set when the reply is about his family: who the family tree opens on. */
  familyTree?: FamilyTreeFocus;
  /** The museum entry this reply came from, e.g. `creature_scylla`. Its picture pops up. */
  entryId?: string;
  /** The animation shown with this reply, such as Odysseus's wanted poster. */
  animation?: ReplyAnimation;
  /** His favourite song, when he was asked about music. */
  song?: ReplySong;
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
