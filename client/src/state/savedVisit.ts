/**
 * @module state/savedVisit
 *
 * Remembers the current visit's id in `localStorage`, so a visitor who reloads
 * can continue where they were. Storage can be unavailable (private browsing,
 * blocked cookies), so every call fails quietly.
 */

const KEY = 'museum-of-the-sea.sessionId';

/** @returns The saved visit id, or `null` if there is none. */
export function loadVisitId(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** @param id - The visit id to remember, or `null` to forget it. */
export function saveVisitId(id: string | null): void {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the visit still works, it just can't be resumed.
  }
}
