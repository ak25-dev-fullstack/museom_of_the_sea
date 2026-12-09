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

/** The two chat modes. Must match ChatMode in client/src/types/poseiden.ts. */
export type ChatMode = 'learning' | 'immersion';
 
/** Request body of `POST /api/chat`. */
export interface ChatRequest {
  /** What the visitor typed (1 to 500 characters after trimming). */
  text: string;
  mode: ChatMode;
}
 
/** Where a Learning Mode answer came from. Only sent in Learning Mode. */
export interface ChatCitation {
  /** The entry id from the-changing-sea.json, e.g. `sacred_bulls_cretan_bull`. */
  entryId: string;
  /** The entry name, e.g. `Sacrificial Bulls & The Cretan Bull`. */
  entryName: string;
  /** scholarView.habitat from the entry. */
  habitat: string;
  /** scholarView.citations from the entry (1 or more source strings). */
  sources: string[];
}
 
/** Poseidon's answer to one visitor message. */
export interface ChatReply {
  /** The mode this answer was written for. */
  mode: ChatMode;
  /** The text to show in the chat bubble. */
  text: string;
  /** False when nothing in the museum matched, so `text` is the fallback line. */
  matched: boolean;
  /** Learning Mode with a match only. Always null in Immersion Mode. */
  citation: ChatCitation | null;
}
 
/**
 * Response body of `POST /api/chat`. The reply is wrapped in an object so a
 * `state` field (patience, mood, offerings, lockout) can be added next to it
 * later without breaking the client.
 */
export interface ChatResponse {
  reply: ChatReply;
}

