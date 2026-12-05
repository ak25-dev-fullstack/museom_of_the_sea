import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Composer from './Composer';

function renderComposer(onSend = vi.fn().mockResolvedValue(true)) {
  render(<Composer maxLength={300} label="Ask a question" placeholder="Ask…" onSend={onSend} />);
  return { onSend, box: screen.getByRole('textbox', { name: 'Ask a question' }) };
}

describe('Composer', () => {
  it('cannot send an empty or blank message', async () => {
    const user = userEvent.setup();
    const { onSend, box } = renderComposer();

    await user.type(box, '   {Enter}');

    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('adds a new line with Shift+Enter instead of sending', async () => {
    const user = userEvent.setup();
    const { onSend, box } = renderComposer();

    await user.type(box, 'one{Shift>}{Enter}{/Shift}two');

    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue('one\ntwo');
  });

  it('stops at the maximum length and shows how many characters are left near it', async () => {
    const user = userEvent.setup();
    const { box } = renderComposer();

    await user.click(box);
    await user.paste('x'.repeat(320));

    expect(box).toHaveValue('x'.repeat(300));
    expect(screen.getByText('0 left')).toBeInTheDocument();
  });

  it('keeps the text when sending fails', async () => {
    const user = userEvent.setup();
    const { box } = renderComposer(vi.fn().mockResolvedValue(false));

    await user.type(box, 'hello{Enter}');

    expect(box).toHaveValue('hello');
  });
});
