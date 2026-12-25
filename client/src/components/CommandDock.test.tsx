// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommandDock from './CommandDock';

const baseProps = {
  mode: 'immersion' as const,
  isThinking: false,
  onSend: vi.fn(),
  onRequestModeChange: vi.fn(),
};

const card = () => document.querySelector('.command-dock-card');

describe('CommandDock lockout', () => {
  afterEach(cleanup);

  it('stays usable and silent when not locked', () => {
    render(<CommandDock {...baseProps} />);

    expect(screen.getByRole('textbox')).not.toBeDisabled();
    expect(screen.queryByText(/abyss has swallowed your voice/i)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(card()).not.toHaveAttribute('inert');
  });

  it('sinks the dock behind the abyss seal while locked', () => {
    render(<CommandDock {...baseProps} isLocked mood="furious" />);

    const seal = screen.getByRole('status');
    expect(seal).toHaveTextContent('The abyss has swallowed your voice');
    expect(seal).toBeVisible();
    expect(screen.getByRole('textbox', { hidden: true })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send message', hidden: true })).toBeDisabled();
    expect(card()).toHaveAttribute('inert');
    expect(card()).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.floating-dock-outer')).toHaveAttribute(
      'data-voice-ripped',
      'true',
    );
  });

  it('shows the offering and release copy during the tide turn', () => {
    const { rerender } = render(<CommandDock {...baseProps} voicePhase="consecrating" />);
    expect(screen.getByRole('status')).toHaveTextContent('The abyss receives your offering');

    rerender(<CommandDock {...baseProps} voicePhase="surfacing" />);
    expect(screen.getByRole('status')).toHaveTextContent('The abyss returns your voice');
    expect(document.querySelector('.floating-dock-outer')).toHaveAttribute(
      'data-voice-phase',
      'surfacing',
    );
  });

  it('sends when unlocked', () => {
    const onSend = vi.fn();
    render(<CommandDock {...baseProps} onSend={onSend} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Who are you?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(onSend).toHaveBeenCalledWith('Who are you?');
  });

  it('ignores Enter and the send button while locked', () => {
    const onSend = vi.fn();
    const { rerender } = render(<CommandDock {...baseProps} onSend={onSend} />);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Let me in' } });

    rerender(<CommandDock {...baseProps} onSend={onSend} isLocked />);
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send message', hidden: true }));

    expect(onSend).not.toHaveBeenCalled();
  });

  it('takes the dock out of the tab order while locked and restores focus on unlock', () => {
    const { rerender } = render(<CommandDock {...baseProps} />);
    const textarea = screen.getByRole('textbox');
    textarea.focus();
    expect(document.activeElement).toBe(textarea);

    rerender(<CommandDock {...baseProps} isLocked />);
    expect(card()).toHaveAttribute('inert');

    rerender(<CommandDock {...baseProps} />);
    expect(card()).not.toHaveAttribute('inert');
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });

  it('exposes wrath and blackout state for the boiling water layer', () => {
    render(<CommandDock {...baseProps} isLocked isWrathMode isWrathBlackout mood="furious" />);
    const outer = document.querySelector('.floating-dock-outer');
    expect(outer).toHaveAttribute('data-wrath', 'true');
    expect(outer).toHaveAttribute('data-wrath-blackout', 'true');
    expect(outer).toHaveAttribute('data-mood', 'furious');
  });
});
