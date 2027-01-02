// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('shows the seal and boiling state while keeping the dock usable during a lockout', () => {
    render(<CommandDock {...baseProps} isLocked mood="furious" />);

    const seal = screen.getByText('Poseidon refuses to answer you');
    expect(seal).toBeVisible();
    expect(screen.getByRole('textbox')).not.toBeDisabled();
    expect(card()).not.toHaveAttribute('inert');
    expect(card()).not.toHaveAttribute('aria-hidden');
    const outer = document.querySelector('.floating-dock-outer');
    expect(outer).toHaveAttribute('data-locked', 'true');
    expect(outer).toHaveAttribute('data-voice-ripped', 'false');
  });

  it('says how to end a lockout and counts the seconds', () => {
    const { rerender } = render(<CommandDock {...baseProps} isLocked lockoutSeconds={42} />);
    const howToEnd = screen.getByText('To calm him, choose an offering or say sorry.');
    expect(howToEnd).toBeVisible();
    expect(screen.getByRole('timer')).toHaveTextContent('Or wait 42 seconds.');
    // Screen readers would read out every second if the time were in a live region.
    expect(screen.getByRole('timer').closest('[role="status"], [aria-live]')).toBeNull();

    // It stays once the visitor types, unlike the placeholder.
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'I am' } });
    rerender(<CommandDock {...baseProps} isLocked lockoutSeconds={1} />);
    expect(howToEnd).toBeVisible();
    expect(screen.getByRole('timer')).toHaveTextContent('Or wait 1 second.');
  });

  it('does not suggest an apology once he has accepted one', () => {
    render(<CommandDock {...baseProps} isLocked lockoutSeconds={42} isApologySpent />);

    expect(screen.getByText(/already accepted one apology/)).toBeVisible();
    expect(screen.queryByText(/say sorry/)).toBeNull();
    expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'Speak if you need help...');
  });

  it('shows no ways out while not locked or during the wrath blackout', () => {
    const { rerender } = render(<CommandDock {...baseProps} />);
    expect(screen.queryByRole('timer')).toBeNull();

    rerender(<CommandDock {...baseProps} isLocked lockoutSeconds={42} isWrathBlackout />);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('The abyss has swallowed your voice');
  });

  it('shows the offering and release copy during the tide turn', () => {
    const { rerender } = render(<CommandDock {...baseProps} voicePhase="consecrating" />);
    expect(screen.getByRole('status')).toHaveTextContent('The abyss receives your offering');
    expect(card()).toHaveAttribute('inert');
    expect(card()).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.floating-dock-outer')).toHaveAttribute(
      'data-voice-ripped',
      'true',
    );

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

  it('sends on Enter and via the send button while locked', () => {
    const onSend = vi.fn();
    render(<CommandDock {...baseProps} onSend={onSend} isLocked />);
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
    const { rerender } = render(<CommandDock {...baseProps} onSend={onSend} isLocked />);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Let me in' } });

    rerender(<CommandDock {...baseProps} onSend={onSend} isLocked isWrathBlackout />);
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send message', hidden: true }));

    expect(onSend).not.toHaveBeenCalled();
    expect(card()).toHaveAttribute('inert');
  });

  it('keeps the dock in the tab order while locked and restores focus after the tide turn', () => {
    const { rerender } = render(<CommandDock {...baseProps} isLocked />);
    const textarea = screen.getByRole('textbox');
    textarea.focus();
    expect(document.activeElement).toBe(textarea);
    expect(card()).not.toHaveAttribute('inert');

    rerender(<CommandDock {...baseProps} voicePhase="consecrating" />);
    expect(card()).toHaveAttribute('inert');

    rerender(<CommandDock {...baseProps} voicePhase="idle" />);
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

describe('CommandDock message length', () => {
  afterEach(cleanup);

  const type = (text: string) =>
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
  const send = () => screen.getByRole('button', { name: 'Send message' });

  it('counts down the last 50 characters', () => {
    render(<CommandDock {...baseProps} />);
    type('a'.repeat(449));
    expect(screen.queryByText(/left$/)).toBeNull();

    type('a'.repeat(450));
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription('50 characters left');
    type('a'.repeat(499));
    expect(screen.getByText('1 character left')).toBeVisible();
    // Screen readers are told once, not with every letter.
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your message is close to the limit of 500 characters.',
    );
  });

  it('sends 500 characters, not counting the spaces around them', () => {
    const onSend = vi.fn();
    render(<CommandDock {...baseProps} onSend={onSend} />);
    type(`  ${'a'.repeat(500)}  `);
    expect(screen.getByText('0 characters left')).toBeVisible();
    fireEvent.click(send());
    expect(onSend).toHaveBeenCalledWith('a'.repeat(500));
  });

  it('keeps a message that is too long, and says why it cannot be sent', async () => {
    const onSend = vi.fn();
    render(<CommandDock {...baseProps} onSend={onSend} />);
    const input = screen.getByRole('textbox');
    await userEvent.click(input);
    await userEvent.paste('a'.repeat(512));
    await userEvent.keyboard('{Enter}');

    expect(onSend).not.toHaveBeenCalled();
    expect(send()).toBeDisabled();
    expect(input).toHaveValue('a'.repeat(512));
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Too long to send: 512 of 500 characters.');
    expect(screen.getByRole('status')).toHaveTextContent('Your message is too long to send.');

    type('a'.repeat(500));
    expect(send()).toBeEnabled();
  });
});

describe('CommandDock mode picker', () => {
  afterEach(cleanup);

  const trigger = (label: 'Learning' | 'Immersion') =>
    screen.getByRole('button', { name: `Conversation mode: ${label}` });
  const option = (label: 'Learning' | 'Immersion') =>
    screen.getByRole('menuitemradio', { name: new RegExp(`^${label}`, 'i') });

  it('shows the active mode on the trigger, with the menu collapsed', () => {
    const { rerender } = render(<CommandDock {...baseProps} mode="immersion" />);
    const immersion = trigger('Immersion');
    expect(immersion).toHaveTextContent('Immersion');
    expect(immersion).toHaveAttribute('aria-haspopup', 'menu');
    expect(immersion).toHaveAttribute('aria-expanded', 'false');

    rerender(<CommandDock {...baseProps} mode="learning" />);
    expect(trigger('Learning')).toHaveTextContent('Learning');
    expect(trigger('Learning')).toHaveAttribute('aria-expanded', 'false');
  });

  it('offers both modes as radios, with the active one checked and focused', () => {
    render(<CommandDock {...baseProps} mode="learning" />);
    fireEvent.click(trigger('Learning'));

    const menu = screen.getByRole('menu', { name: 'Conversation mode' });
    expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(2);
    expect(option('Learning')).toHaveAttribute('aria-checked', 'true');
    expect(option('Immersion')).toHaveAttribute('aria-checked', 'false');
    expect(trigger('Learning')).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(option('Learning'));
  });

  it('asks for the other mode and hands focus back to the trigger first', () => {
    const onRequestModeChange = vi.fn(() => document.activeElement);
    render(
      <CommandDock {...baseProps} mode="learning" onRequestModeChange={onRequestModeChange} />,
    );

    fireEvent.click(trigger('Learning'));
    fireEvent.click(option('Immersion'));

    expect(onRequestModeChange).toHaveBeenCalledWith('immersion');
    expect(onRequestModeChange.mock.results.at(0)?.value).toBe(trigger('Learning'));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger('Learning')).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('CommandDock height', () => {
  afterEach(cleanup);

  const input = () => screen.getByRole('textbox');

  it('stays small when the app focuses it, and opens when the visitor clicks it', () => {
    render(<CommandDock {...baseProps} />);
    expect(input()).toHaveFocus();
    expect(card()).toHaveAttribute('data-expanded', 'false');

    fireEvent.click(input());
    expect(card()).toHaveAttribute('data-expanded', 'true');
  });

  it('closes after a click elsewhere, but not while there is a draft', async () => {
    render(<CommandDock {...baseProps} />);
    fireEvent.click(input());
    fireEvent.pointerDown(document.body);
    expect(card()).toHaveAttribute('data-expanded', 'true');
    fireEvent.click(document.body);
    expect(card()).toHaveAttribute('data-expanded', 'false');

    await userEvent.type(input(), 'Who is Triton?');
    fireEvent.click(document.body);
    expect(card()).toHaveAttribute('data-expanded', 'true');
  });

  it('stays open while the visitor chooses a mode and answers the warning', () => {
    render(
      <>
        <CommandDock {...baseProps} />
        <dialog open>
          <button type="button">Enter Learning Mode</button>
        </dialog>
      </>,
    );
    fireEvent.click(input());
    fireEvent.click(screen.getByRole('button', { name: /^conversation mode/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^learning/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    expect(card()).toHaveAttribute('data-expanded', 'true');
  });
});
