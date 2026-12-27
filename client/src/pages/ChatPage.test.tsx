// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MODE_SWITCH_SKIP_KEY } from '../utils/modeSwitchChoice';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
}));

// Drawn on a canvas, which jsdom does not have. It has its own tests.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

const toLearning = () =>
  fireEvent.click(screen.getByRole('button', { name: /switch to learning mode/i }));
const toImmersion = () =>
  fireEvent.click(screen.getByRole('button', { name: /switch to immersion mode/i }));

describe('ChatPage mode switch warning', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    // jsdom has no modal dialogs, so open and close them by attribute.
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
  });

  afterEach(cleanup);

  it('warns before switching in both directions', () => {
    render(<ChatPage />);

    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));

    toImmersion();
    expect(screen.getByRole('dialog', { name: 'Switch to Immersion Mode?' })).toBeInTheDocument();
  });

  it('stays in the same mode on Cancel', () => {
    render(<ChatPage />);

    toLearning();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /switch to learning mode/i })).toBeInTheDocument();
  });

  it.each([
    { hidden: 'Learning', other: 'Immersion' },
    { hidden: 'Immersion', other: 'Learning' },
  ])('hides only the $hidden Mode warning after "Don\'t ask again"', ({ hidden, other }) => {
    render(<ChatPage />);
    // The chat starts in Immersion Mode, so switch once first to test the other direction.
    if (hidden === 'Immersion') {
      toLearning();
      fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    }
    const switchTo = { Learning: toLearning, Immersion: toImmersion };

    switchTo[hidden as keyof typeof switchTo]();
    fireEvent.click(screen.getByRole('checkbox', { name: "Don't ask again" }));
    fireEvent.click(screen.getByRole('button', { name: `Enter ${hidden} Mode` }));

    switchTo[other as keyof typeof switchTo]();
    expect(screen.getByRole('dialog', { name: `Switch to ${other} Mode?` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Enter ${other} Mode` }));

    switchTo[hidden as keyof typeof switchTo]();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the warning again after New Audience', () => {
    render(<ChatPage />);

    toLearning();
    fireEvent.click(screen.getByRole('checkbox', { name: "Don't ask again" }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    toImmersion();
    fireEvent.click(screen.getByRole('button', { name: 'Enter Immersion Mode' }));

    fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
  });

  it('ignores a choice saved for good by an older version', () => {
    window.localStorage.setItem(MODE_SWITCH_SKIP_KEY, 'true');
    render(<ChatPage />);

    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
  });
});
