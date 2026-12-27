// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MessageBubble from './MessageBubble';

describe('MessageBubble edit box', () => {
  afterEach(cleanup);

  it('stops at the 500 characters the server accepts', async () => {
    const onEdit = vi.fn();
    render(
      <MessageBubble
        message={{ id: '1', sender: 'user', text: 'Who is Medusa?', timestamp: 1 }}
        onEdit={onEdit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.paste('a'.repeat(600));
    await userEvent.click(screen.getByRole('button', { name: 'Save and Resend' }));

    expect(onEdit).toHaveBeenCalledWith('1', 'a'.repeat(500));
  });
});
