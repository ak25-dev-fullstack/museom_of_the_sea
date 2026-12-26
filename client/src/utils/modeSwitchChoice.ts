/**
 * @module utils/modeSwitchChoice
 *
 * Remembers the "Don't ask again" choice on the mode switch warning. Each direction has its own
 * choice, so hiding the warning for Learning Mode leaves the one for Immersion Mode showing.
 * It lasts for this visit only, because the next visitor may use the same screen. Storage can be
 * blocked (private browsing or kiosk browsers); then the warning simply keeps showing.
 */
import type { ChatMode } from '../types/museumOfTheSea';

export const MODE_SWITCH_SKIP_KEY = 'museum_skip_mode_switch_warning';

const MODES: ChatMode[] = ['learning', 'immersion'];

function skipKey(targetMode: ChatMode): string {
  return `${MODE_SWITCH_SKIP_KEY}_${targetMode}`;
}

/** True when the visitor ticked "Don't ask again" for switching into this mode. */
export function shouldSkipModeSwitchWarning(targetMode: ChatMode): boolean {
  try {
    return window.sessionStorage.getItem(skipKey(targetMode)) === 'true';
  } catch {
    return false;
  }
}

/** Saves the "Don't ask again" choice for switching into this mode. */
export function saveSkipModeSwitchWarning(targetMode: ChatMode): void {
  try {
    window.sessionStorage.setItem(skipKey(targetMode), 'true');
  } catch {
    // Carry on without saving.
  }
}

/** Forgets both choices, so the next visitor sees the warnings. */
export function clearSkipModeSwitchWarning(): void {
  try {
    MODES.forEach((mode) => window.sessionStorage.removeItem(skipKey(mode)));
  } catch {
    // Nothing was saved either.
  }
}
