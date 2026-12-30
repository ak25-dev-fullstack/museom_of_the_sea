// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommandDock from './CommandDock';

const baseProps = {
  mode: 'immersion' as const,
  isThinking: false,
  onSend: vi.fn(),
  onRequestModeChange: vi.fn(),
};

/** Keeps the typed text, as `ChatPage` does. */
function Dock(props: Omit<ComponentProps<typeof CommandDock>, 'inputText' | 'onInputChange'>) {
  const [inputText, setInputText] = useState('');
  return <CommandDock {...props} inputText={inputText} onInputChange={setInputText} />;
}

const card = () => document.querySelector('.command-dock-card');

describe('CommandDock lockout', () => {
  afterEach(cleanup);

  it('stays usable and silent when not locked', () => {
    render(<Dock {...baseProps} />);

    expect(screen.getByRole('textbox')).not.toBeDisabled();
    expect(screen.queryByText(/abyss has swallowed your voice/i)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(card()).not.toHaveAttribute('inert');
  });

  it('shows the seal and boiling state while keeping the dock usable during a lockout', () => {
    render(<Dock {...baseProps} isLocked mood="furious" />);

    const seal = screen.getByRole('status');
    expect(seal).toHaveTextContent('The abyss has swallowed your voice');
    expect(seal).toBeVisible();
    expect(screen.getByRole('textbox')).not.toBeDisabled();
    expect(card()).not.toHaveAttribute('inert');
    expect(card()).not.toHaveAttribute('aria-hidden');
    const outer = document.querySelector('.floating-dock-outer');
    expect(outer).toHaveAttribute('data-locked', 'true');
    expect(outer).toHaveAttribute('data-voice-ripped', 'false');
  });

  it('shows the offering and release copy during the tide turn', () => {
    const { rerender } = render(<Dock {...baseProps} voicePhase="consecrating" />);
    expect(screen.getByRole('status')).toHaveTextContent('The abyss receives your offering');
    expect(card()).toHaveAttribute('inert');
    expect(card()).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.floating-dock-outer')).toHaveAttribute(
      'data-voice-ripped',
      'true',
    );

    rerender(<Dock {...baseProps} voicePhase="surfacing" />);
    expect(screen.getByRole('status')).toHaveTextContent('The abyss returns your voice');
    expect(document.querySelector('.floating-dock-outer')).toHaveAttribute(
      'data-voice-phase',
      'surfacing',
    );
  });

  it('sends when unlocked', () => {
    const onSend = vi.fn();
    render(<Dock {...baseProps} onSend={onSend} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Who are you?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(onSend).toHaveBeenCalledWith('Who are you?');
  });

  it('sends on Enter and via the send button while locked', () => {
    const onSend = vi.fn();
    render(<Dock {...baseProps} onSend={onSend} isLocked />);
    const textarea = screen.getByRole('textbox');

    fireEvent.change(textarea, { target: { value: 'Sorry for calling you stupid' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Sorry for calling you stupid');

    fireEvent.change(textarea, { target: { value: 'Who is Zeus?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSend).toHaveBeenCalledWith('Who is Zeus?');
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it('ignores Enter and the send button during the wrath blackout', () => {
    const onSend = vi.fn();
    const { rerender } = render(<Dock {...baseProps} onSend={onSend} isLocked />);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Let me in' } });

    rerender(<Dock {...baseProps} onSend={onSend} isLocked isWrathBlackout />);
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send message', hidden: true }));

    expect(onSend).not.toHaveBeenCalled();
    expect(card()).toHaveAttribute('inert');
  });

  it('keeps the dock in the tab order while locked and restores focus after the tide turn', () => {
    const { rerender } = render(<Dock {...baseProps} isLocked />);
    const textarea = screen.getByRole('textbox');
    textarea.focus();
    expect(document.activeElement).toBe(textarea);
    expect(card()).not.toHaveAttribute('inert');

    rerender(<Dock {...baseProps} voicePhase="consecrating" />);
    expect(card()).toHaveAttribute('inert');

    rerender(<Dock {...baseProps} voicePhase="idle" />);
    expect(card()).not.toHaveAttribute('inert');
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });

  it('exposes wrath and blackout state for the boiling water layer', () => {
    render(<Dock {...baseProps} isLocked isWrathMode isWrathBlackout mood="furious" />);
    const outer = document.querySelector('.floating-dock-outer');
    expect(outer).toHaveAttribute('data-wrath', 'true');
    expect(outer).toHaveAttribute('data-wrath-blackout', 'true');
    expect(outer).toHaveAttribute('data-mood', 'furious');
  });
});

describe('CommandDock message length', () => {
  afterEach(cleanup);

  it('stops at the 500 characters the server accepts', async () => {
    const onSend = vi.fn();
    render(<Dock {...baseProps} onSend={onSend} />);

    await userEvent.click(screen.getByRole('textbox'));
    await userEvent.paste('a'.repeat(600));
    await userEvent.keyboard('{Enter}');

    expect(onSend).toHaveBeenCalledWith('a'.repeat(500));
  });
});
