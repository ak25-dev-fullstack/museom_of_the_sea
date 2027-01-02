/**
 * @module @museum/shared
 *
 * Types shared by the client and the server. Only the *shapes that cross the
 * network* belong here (API requests and responses). Content types, such as
 * dialogue nodes, belong to the server, because the client never receives
 * the full dialogue graph.
 */

/** Response body of `GET /api/health`. */
export interface HealthResponse {
  status: 'ok';
  /** Server uptime in seconds. */
  uptime: number;
}

/** Body of every error response sent by the API. */
export interface ApiErrorBody {
  error: {
    /** Machine-readable code, e.g. `NOT_FOUND` or `VALIDATION_ERROR`. */
    code: string;
    /** Human-readable message that is safe to show to the user. */
    message: string;
    /** Optional extra detail, e.g. which fields failed validation. */
    details?: unknown;
  };
}

/** The two chat modes. Must match ChatMode in client/src/types/museumOfTheSea.ts. */
export type ChatMode = 'learning' | 'immersion';

/** Request body of `POST /api/chat`. */
export interface ChatRequest {
  /**
   * The `sessionId` from the last response, so follow-ups like "Who killed
   * her?" know what the visitor was asking about. Leave it out on the first
   * message; the server starts a new session.
   */
  sessionId?: string;
  /** What the visitor typed (1 to 500 characters after trimming). */
  text: string;
  mode: ChatMode;
  /** True when the visitor has Poseidon's voice on, so a reply without a recording is spoken too. */
  voice?: boolean;
  /** The `exchangeId`s of the questions the visitor deleted since the last message. */
  forget?: string[];
}

/** Where a Learning Mode answer came from. Only sent in Learning Mode. */
export interface ChatCitation {
  /** The entry id from the content file, e.g. `god_poseidon`. */
  entryId: string;
  /** The entry title, e.g. `Poseidon (Neptune)`. */
  entryName: string;
  /** The entry's exhibit topic, e.g. `Poseidon`. */
  topic: string;
  /** The entry's citations (1 or more source strings). */
  sources: string[];
}

/**
 * What kind of reply Poseidon gave, so the client can show each one the right way.
 * - answer: from a museum entry (Learning Mode adds a citation)
 * - smallTalk: thanks, greetings, goodbyes, "ok" and similar
 * - help: what the museum holds and what to ask
 * - care: the visitor may be in danger or is grieving. Show it plainly, with no buttons.
 * - insult: the visitor was rude (Learning Mode: a fourth-wall notice)
 * - notFound: nothing in the museum matched
 * - ai: written by the AI fallback, not from the museum. Show it as "AI, unverified".
 * - locked: Poseidon has lost patience and won't answer until `state.lockedUntil`
 */
export type ReplyKind =
  'answer' | 'smallTalk' | 'help' | 'care' | 'insult' | 'notFound' | 'ai' | 'locked';

/** Poseidon's mood, from his patience: calm above 66, agitated above 33, furious below. */
export type Mood = 'calm' | 'agitated' | 'furious';

/** Poseidon's patience with this visitor. Learning Mode never changes it. */
export interface ChatState {
  /** 0 to 100. In Immersion Mode an insult costs 34, an apology gives back 34 and any other message 5. */
  patience: number;
  mood: Mood;
  /**
   * While set (ms since 1970), Poseidon refuses to answer: every reply has
   * kind "locked". Null when he is talking.
   */
  lockedUntil: number | null;
  /**
   * True once an apology has ended a lockout. It works only once, so from then on only an offering
   * or waiting ends one. Left out until then.
   */
  apologySpent?: true;
}

/** One spoken phrase of a recording, with when it is heard (seconds from the start). */
export interface VoiceCue {
  text: string;
  start: number;
  end: number;
}

/** The recording of a reply. */
export interface ReplyVoice {
  /**
   * Address of the audio file, e.g. `/audio/poseidon/replies/odysseus.mp3`, or
   * `/api/voice/<id>.mp3` for a reply spoken on the spot or joined from two recordings. The
   * server keeps the ones spoken on the spot only for a while.
   */
  src: string;
  /** Its phrases in order. Joined with spaces they are exactly the reply's `text`. */
  cues: VoiceCue[];
}

/**
 * Who Poseidon's family tree opens on: `everyone` for the whole tree, or one
 * relative. Their stories are in `client/src/content/familyTree.ts`.
 */
export type FamilyTreeFocus =
  | 'everyone'
  | 'kronos'
  | 'rhea'
  | 'hestia'
  | 'demeter'
  | 'hera'
  | 'hades'
  | 'zeus'
  | 'amphitrite'
  | 'medusa'
  | 'thoosa'
  | 'aethra'
  | 'triton'
  | 'pegasus'
  | 'polyphemus'
  | 'theseus'
  | 'athena'
  | 'ares'
  | 'apollo'
  | 'artemis';

/**
 * An animation the client plays with a reply.
 * - wantedPoster: a wanted poster of Odysseus drops into the chat
 */
export type ReplyAnimation = 'wantedPoster';

/** A song that plays with a reply, from its official YouTube video. */
export interface ReplySong {
  title: string;
  artist: string;
  /** The id in the video's address: youtube.com/watch?v=<id>. */
  youtubeId: string;
}

/** Poseidon's answer to one visitor message. */
export interface ChatReply {
  /** The mode this answer was written for. */
  mode: ChatMode;
  /** What kind of reply this is. */
  kind: ReplyKind;
  /** The text to show in the chat bubble. */
  text: string;
  /** True only when `text` comes from a museum entry (kind "answer"). */
  matched: boolean;
  /** Learning Mode with a match only. Always null in Immersion Mode. */
  citation: ChatCitation | null;
  /** Poseidon's recording of `text`. Immersion Mode only, and left out when there is none. */
  voice?: ReplyVoice;
  /** Set when the visitor asked about his family: offer the family tree, opened on this relative. */
  familyTree?: FamilyTreeFocus;
  /** What to play with the reply. Immersion Mode only, and left out when there is none. */
  animation?: ReplyAnimation;
  /** Only when he was asked about music, in Immersion Mode: his favourite song. */
  song?: ReplySong;
}

/**
 * Response body of `POST /api/chat`: the reply, what to ask next, and
 * Poseidon's patience with this visitor.
 */
export interface ChatResponse {
  reply: ChatReply;
  /**
   * Up to 3 questions the visitor could ask next, such as "Tell me about
   * Triton". Each one is answered by a museum entry. Empty after an insult
   * and while Poseidon refuses to answer (kind "locked").
   * The client can show them as buttons that send the text as a message.
   */
  suggestions: string[];
  /**
   * The museum entry the reply came from, e.g. `creature_scylla`, in both modes, so the client can
   * show its picture. Left out when the reply is not from an entry.
   */
  entryId?: string;
  /**
   * Names this question and its reply. Send it back in `forget` when the visitor deletes them.
   * Left out of a care reply, which is never remembered.
   */
  exchangeId?: string;
  /** Send this back as `sessionId` with the next message. */
  sessionId: string;
  /** Poseidon's patience and mood after this message, for the mood indicator. */
  state: ChatState;
  /**
   * True when the visitor may ask for a better answer to this message with
   * `POST /api/chat/regenerate`. Always false when the AI is off.
   */
  canRegenerate: boolean;
}

/** Request body of `POST /api/chat/regenerate`: the last answer was not what the visitor asked. */
export interface RegenerateRequest {
  /** The `sessionId` from the last chat response. */
  sessionId: string;
  /** As in {@link ChatRequest}. */
  voice?: boolean;
  /** As in {@link ChatRequest}. */
  forget?: string[];
}

/**
 * Response body of `POST /api/chat/regenerate`. The reply takes the place of
 * the last one. Null when there is no better answer: keep the old one.
 * It works once per question and never changes Poseidon's patience.
 */
export interface RegenerateResponse {
  reply: ChatReply | null;
}

/** The genuine offerings on the shelf. The rotten anchovy never reaches the server. */
export type OfferingTier = 'minor' | 'medium' | 'grand';

/** Request body of `POST /api/chat/offering`: the visitor picks an offering. */
export interface OfferingRequest {
  /** The `sessionId` from the last chat response. */
  sessionId: string;
  mode: ChatMode;
  /** Every tier ends the lockout the same way for now. */
  tier: OfferingTier;
}

/**
 * Response body of `POST /api/chat/offering`. During a lockout the offering
 * ends it, every time: `state.lockedUntil` is null and he is agitated.
 * Otherwise nothing changes. There is no reply text: the client shows its own.
 */
export interface OfferingResponse {
  sessionId: string;
  state: ChatState;
}
