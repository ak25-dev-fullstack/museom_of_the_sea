/**
 * @module api/client
 *
 * The only place the frontend talks to the backend. Components call these
 * typed functions instead of using `fetch` directly, so error handling and
 * URLs stay in one place.
 */
import type { ApiErrorBody, HealthResponse, TurnRequest, TurnResponse } from '@museum/shared';

/** An error returned by the API (or a network failure, with status 0). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Sends a request to the API and parses the JSON response.
 *
 * @param path - Path under `/api`, e.g. `/health`.
 * @param init - Optional fetch options (method, body, …).
 * @returns The parsed response body.
 * @throws {ApiError} If the network fails or the server returns an error status.
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the museum server.');
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      res.status,
      body?.error.code ?? 'UNKNOWN_ERROR',
      body?.error.message ?? `Request failed with status ${res.status}.`,
    );
  }

  return (await res.json()) as T;
}

/** Checks that the backend is up. */
export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health');
}

/**
 * Starts a visit to the changing sea room (`POST /api/sessions`).
 *
 * @returns The first view: the guide's welcome and the exhibit choices.
 */
export function startSession(): Promise<TurnResponse> {
  return request<TurnResponse>('/sessions', {
    method: 'POST',
    body: JSON.stringify({ room: 'changing-sea' }),
  });
}

/**
 * Fetches the latest view of a visit (`GET /api/sessions/:id`), e.g. to resume it.
 *
 * @param sessionId - The visit's id.
 * @throws {ApiError} `404 SESSION_NOT_FOUND` if the server no longer knows the visit.
 */
export function getSession(sessionId: string): Promise<TurnResponse> {
  return request<TurnResponse>(`/sessions/${encodeURIComponent(sessionId)}`);
}

/**
 * Sends one turn, a clicked choice or a typed message (`POST /api/sessions/:id/turns`).
 *
 * @param sessionId - The visit's id.
 * @param turn - What the visitor did.
 * @returns The new view.
 * @throws {ApiError} e.g. `409 CHOICE_NOT_AVAILABLE` or `409 VISIT_ENDED`.
 */
export function sendTurn(sessionId: string, turn: TurnRequest): Promise<TurnResponse> {
  return request<TurnResponse>(`/sessions/${encodeURIComponent(sessionId)}/turns`, {
    method: 'POST',
    body: JSON.stringify(turn),
  });
}
