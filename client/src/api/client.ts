/**
 * @module api/client
 *
 * The one place the client talks to the server. Components never call `fetch` themselves: they
 * use the functions here, which send the request shapes from `@museum/shared` and return its
 * response shapes.
 *
 * URLs are relative (`/api/...`): in development Vite forwards them to Express (see
 * `vite.config.ts`). A failed request throws an {@link ApiError} carrying the server's
 * `{ error: { code, message } }`, whose message is safe to show to the visitor.
 */
import type { ApiErrorBody, ChatRequest, ConversationResponse, ResetRequest } from '@museum/shared';

/** A request the server refused, or one that never reached it. */
export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  /** The server's error code, e.g. `SESSION_NOT_FOUND`, or `NETWORK_ERROR`. */
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** POSTs a JSON body and returns the JSON reply, or throws an {@link ApiError}. */
async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'The sea is silent: the server could not be reached.');
  }

  const data: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const error = (data as Partial<ApiErrorBody> | undefined)?.error;
    throw new ApiError(
      res.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? 'Something went wrong. Please try again.',
    );
  }
  return data as T;
}

/**
 * Sends the visitor's message to Poseidon (`POST /api/chat`).
 *
 * @param request - The text, the mode, and the session id from an earlier response (leave it
 *   out on the first message).
 * @param signal - Optional, to cancel the request.
 * @returns Poseidon's reply, the session state, and up to 3 `suggestions` for the next message.
 */
export function sendChat(request: ChatRequest, signal?: AbortSignal) {
  return post<ConversationResponse>('/api/chat', request, signal);
}

/**
 * Starts a fresh audience (`POST /api/reset`).
 *
 * @param request - The session to reset; leave `sessionId` out to start a new one.
 * @param signal - Optional, to cancel the request.
 * @returns Poseidon's greeting, the fresh state, and the first `suggestions`.
 */
export function resetConversation(request: ResetRequest = {}, signal?: AbortSignal) {
  return post<ConversationResponse>('/api/reset', request, signal);
}
