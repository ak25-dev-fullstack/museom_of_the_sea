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

// ── Conversation API: POST /api/chat, /api/tribute, /api/reset ─────────────────────────────────
// The server owns every value in `SessionStateView`. The client only ever sends the request
// shapes below; any other field it adds is dropped by the server's validation.

/** How the visitor talks to Poseidon. `learning` turns the anger mechanics off. */
export type ChatMode = 'learning' | 'immersion';

/** Poseidon's patience: 3 is full, 0 means the visitor is locked out. */
export type PatienceLevel = 0 | 1 | 2 | 3;

/** Poseidon's mood, which follows patience (3 calm, 2 agitated, 1 furious, 0 refusal). */
export type MoodLevel = 'calm' | 'agitated' | 'furious' | 'refusal';

/** Size of a tribute gift. */
export type TributeLevel = 'minor' | 'medium' | 'grand';

/** A gift the visitor can offer while locked out. */
export interface TributeOffering {
  id: string;
  label: string;
  level: TributeLevel;
  /** How much patience the gift gives back. */
  patienceRestore: 1 | 2 | 3;
  /** The one-time Rotten Anchovy: accepting it angers Poseidon instead. */
  isCursed?: boolean;
}

/** Whether a reply is myth or historical fact. Every lore reply carries one; the brief requires it. */
export type LoreKind = 'myth' | 'history';

/** A source shown under a reply in learning mode. */
export interface ChatCitation {
  id: string;
  /** Work and passage, e.g. "Iliad 15.187-193". */
  title: string;
  /** Author or organisation, e.g. "Homer" or "NOAA". */
  source: string;
  /** The fact the reply is based on. */
  snippet: string;
  /** A link to the source, when the lore has a checked one. */
  url?: string;
}

/** One reply from Poseidon. */
export interface ChatMessage {
  id: string;
  sender: 'poseidon';
  text: string;
  /** Milliseconds since the Unix epoch. */
  timestamp: number;
  mode: ChatMode;
  /**
   * Myth or history, on every reply that comes from a lore entry, in both modes. Absent on
   * replies that tell no lore, such as the greeting or the out-of-scope reply.
   */
  kind?: LoreKind;
  /** Learning mode only. */
  citations?: ChatCitation[];
  /** True when the reply steps outside the story, e.g. a learning-mode notice. */
  isFourthWall?: boolean;
}

/** The session state the client may see. Read-only for the client: it is never sent back. */
export interface SessionStateView {
  patience: PatienceLevel;
  mood: MoodLevel;
  isLocked: boolean;
  lockoutCount: number;
  wrathMode: boolean;
  offerings: TributeOffering[];
  hasUsedAnchovy: boolean;
  wrathBlackoutActive: boolean;
}

/** Body of `POST /api/chat`. Leave `sessionId` out on the first message to start a session. */
export interface ChatRequest {
  /** A session id the server created earlier. The client never makes one up. */
  sessionId?: string;
  /** 1–300 characters after trimming. */
  text: string;
  mode: ChatMode;
}

/** Body of `POST /api/tribute`. */
export interface TributeRequest {
  sessionId: string;
  offeringId: string;
}

/** Body of `POST /api/reset`. Leave `sessionId` out to start a new session. */
export interface ResetRequest {
  sessionId?: string;
}

/** Response body of `POST /api/chat`, `/api/tribute` and `/api/reset`. */
export interface ConversationResponse {
  /** The server-created session id. Send it back on the next request. */
  sessionId: string;
  message: ChatMessage;
  state: SessionStateView;
  /**
   * Up to 3 questions the visitor can send next, built by the server from the session. Each one
   * leads to a real answer when sent back as `text`. Empty while the visitor is locked out.
   */
  suggestions: string[];
}
